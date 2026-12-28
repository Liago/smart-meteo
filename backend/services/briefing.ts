import { createHash } from 'crypto';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod';
import { getSmartForecast } from '../engine/smartEngine';
import type { WeatherAlert } from '../types';
import { buildPeriods, localIso, toLocal, type ForecastPeriod } from '../utils/reliability';
import { getAccuracyReport, type SourceAccuracyReport } from './accuracy';
import { consumeQuota, getCached, setCached } from './aiStore';
import { getClimateNormal, type ClimateNormal } from './climate';
import {
	STYLE_RULES,
	UnusableAnswerError,
	claude,
	claudeModel,
	envLimit,
	fallbackParams,
} from './claude';

/**
 * I testi di Claude sulla previsione: la giornata, le prossime 48 ore, l'aria,
 * le allerte e l'accordo fra le fonti.
 *
 * Una chiamata sola per tutti, condivisa in cache fra chi guarda la stessa
 * località. L'endpoint è pubblico, quindi il client manda solo le coordinate:
 * qualunque testo libero finirebbe in una risposta servita anche ad altri.
 */

const CACHE_HOURS = 3;
/** Previsione, archivio e Claude devono stare insieme nei 60 s di Netlify. */
const TIMEOUT_MS = 35_000;
const NORMAL_TIMEOUT_MS = 10_000;
const DEFAULT_DAILY_LIMIT = 60;

export interface BriefingPeriod extends ForecastPeriod {
	text: string;
}

export interface Briefing {
	generated_at: string;
	title: string;
	day: string;
	comparison: string | null;
	reliability: string;
	periods: BriefingPeriod[];
	air: string | null;
	sources: string | null;
	alerts: { id: string; explanation: string; advice: string }[];
	normal: ClimateNormal | null;
}

export class DailyLimitError extends Error {}

const BriefingOutput = z.object({
	title: z.string().describe('Titolo della giornata, al massimo 6 parole'),
	day: z.string().describe('Come sarà la giornata da adesso in poi, 2-4 frasi'),
	comparison: z
		.string()
		.nullable()
		.describe('Confronto con la media climatica, una frase. null se manca media_climatica'),
	reliability: z.string().describe('Quanto fidarsi della previsione a 48 ore e perché, 1-2 frasi'),
	periods: z
		.array(z.object({ id: z.string(), text: z.string() }))
		.describe('Una voce per ogni fascia ricevuta, stesso id, al massimo 25 parole ciascuna'),
	air: z.string().nullable().describe("Che aria si respira, 2-3 frasi. null se manca aria"),
	sources: z
		.string()
		.nullable()
		.describe('Dove le fonti concordano o divergono e cosa cambia per chi legge, 1-2 frasi. null se manca accordo_fonti'),
	alerts: z
		.array(z.object({ id: z.string(), explanation: z.string(), advice: z.string() }))
		.describe('Una voce per ogni allerta ricevuta, stesso id. Lista vuota se non ce ne sono'),
});

const SYSTEM = `Sei il meteorologo di Smart Meteo, un'app che unisce più fonti in una previsione sola. Ricevi in JSON la previsione già elaborata per una località e ne scrivi i testi.

${STYLE_RULES}

day: parti da ciò che cambia i programmi (pioggia, vento, gelo, caldo, allerte), poi il resto. Il testo resta in vista per qualche ora: non scrivere la temperatura di questo istante.
periods: racconta il tempo della fascia. Quando parli di pioggia usa il termine in "pioggia_termine" con la percentuale. Fiducia e numeri principali sono già sullo schermo accanto al testo: non ripetere la parola «fiducia».
reliability: usa i livelli "fiducia" e i "motivi" ricevuti, senza cambiarli. "errore_verificato" è l'errore medio in °C delle fonti sulla temperatura del momento, misurato sulle osservazioni: se lo citi, di' che riguarda le condizioni attuali e non il giorno dopo.
comparison: "scarto_massima" è già calcolato (positivo = più caldo della media). Sotto 2 gradi in valore assoluto la giornata è nella norma. Un giorno solo non dice nulla sul clima.
air: di' come incide su chi fa attività all'aperto e su chi è sensibile, e quale inquinante pesa di più rispetto alla sua soglia. I valori OMS sono medie sulle 24 ore (O3 su 8 ore), mentre il dato è orario: un confronto è indicativo. Niente consigli medici.
alerts: explanation dice cosa succede, dove e quando, in 1-2 frasi. advice dà uno o due comportamenti prudenti e concreti. Non abbassare né alzare la gravità del bollettino, che resta il riferimento.`;

/** Linee guida OMS 2021, µg/m³. */
const WHO_LIMITS = { pm2_5: 15, pm10: 45, no2: 25, o3: 100, so2: 40 };

const round = (v: unknown): number | null =>
	typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;

function airInput(forecast: any) {
	const air = forecast.current?.air_quality;
	if (!air) return null;
	const pollutants = Object.entries(WHO_LIMITS)
		.map(([id, limit]) => ({ id, valore: round(air[id]), linea_guida_oms: limit }))
		.filter(p => p.valore !== null);
	if (!pollutants.length && air.european_aqi == null && air.aqi_us_epa == null) return null;
	return {
		indice_europeo: round(air.european_aqi),
		indice_epa_1_6: round(air.aqi_us_epa),
		inquinanti_ug_m3: pollutants,
		pollini: (forecast.pollen ?? [])
			.filter((p: any) => p.daily_level && p.daily_level !== 'none')
			.map((p: any) => ({ specie: p.label, livello_di_oggi: p.daily_level })),
	};
}

/** Errore medio delle sole fonti usate, e solo con campioni sufficienti. */
export function verifiedError(report: SourceAccuracyReport[], sourcesUsed: string[]): number | null {
	const rows = report.filter(
		r => r.metric === 'temperature' && r.affects_weight && sourcesUsed.includes(r.source_id)
	);
	if (!rows.length) return null;
	return Number((rows.reduce((sum, r) => sum + r.mae, 0) / rows.length).toFixed(1));
}

/**
 * I dati per Claude. Pura, così i test vedono esattamente cosa esce dal server:
 * né coordinate né nome della località.
 */
export function buildBriefingInput(
	forecast: any,
	normal: ClimateNormal | null,
	accuracy: SourceAccuracyReport[],
	now: Date
) {
	const offset = forecast.utc_offset_seconds ?? 0;
	const nowLocal = localIso(now, offset);
	const today = nowLocal.slice(0, 10);
	// Per data, mai per posizione: `daily` può cominciare da ieri.
	const day = (forecast.daily ?? []).find((d: any) => d.date?.slice(0, 10) === today) ?? null;
	const periods = buildPeriods(forecast.hourly ?? [], nowLocal, forecast.confidence?.level ?? null);
	const alerts: WeatherAlert[] = forecast.alerts ?? [];
	const max = round(day?.temp_max);

	const data = {
		ora_locale: nowLocal,
		oggi: day && {
			massima: max,
			minima: round(day.temp_min),
			pioggia_mm: round(day.precipitation_mm),
			probabilita_pioggia: round(day.precipitation_prob),
			uv_massimo: round(day.uv_index_max),
		},
		media_climatica: normal && {
			periodo: normal.period,
			massima: normal.temp_max,
			minima: normal.temp_min,
			scarto_massima: max === null ? null : Number((max - normal.temp_max).toFixed(1)),
		},
		fasce: periods.map(p => ({
			id: p.id,
			fascia: p.label,
			temperatura: [round(p.temp_min), round(p.temp_max)],
			pioggia_probabilita: p.precipitation_prob,
			pioggia_termine: p.precipitation_term,
			pioggia_mm: p.precipitation_mm,
			neve_cm: p.snowfall_cm,
			vento_kmh: p.wind_kmh,
			raffiche_kmh: p.gust_kmh,
			rischio_temporali_0_100: p.storm_index,
			nuvole_percento: p.cloud_cover,
			condizioni: p.conditions,
			fiducia: p.confidence,
			motivi: p.reasons,
		})),
		aria: airInput(forecast),
		accordo_fonti: forecast.confidence && {
			punteggio_0_100: forecast.confidence.score,
			fonti: forecast.confidence.sources_count,
			temperatura_attuale: forecast.confidence.temperature,
			probabilita_pioggia_attuale: forecast.confidence.precipitation_prob,
			errore_verificato: verifiedError(accuracy, forecast.sources_used ?? []),
		},
		// Id brevi: quelli dei provider sono lunghi e il modello li ricopierebbe male.
		allerte: alerts.map((a, i) => ({
			id: `a${i + 1}`,
			evento: a.event ?? a.headline ?? null,
			gravita: a.severity,
			zona: a.areaName ?? null,
			dal: toLocal(a.effectiveTime, offset),
			al: toLocal(a.expireTime, offset),
			testo: a.description?.slice(0, 2000) ?? null,
		})),
	};
	return { data, periods, alerts, nowLocal };
}

/**
 * Chiave della cache. Le allerte ne fanno parte: un bollettino appena emesso
 * deve avere subito la sua spiegazione, non fra tre ore.
 */
export function briefingKey(lat: number, lon: number, day: string, alerts: WeatherAlert[]): string {
	const signature = createHash('sha256')
		.update(alerts.map(a => `${a.id}|${a.severity}|${a.expireTime}`).sort().join('\n'))
		.digest('hex')
		.slice(0, 12);
	return `briefing:v1:${lat.toFixed(2)}:${lon.toFixed(2)}:${day}:${signature}`;
}

/** Toglie le fasce già trascorse da un testo servito dalla cache. */
export function withoutPastPeriods(briefing: Briefing, nowLocal: string): Briefing {
	return { ...briefing, periods: briefing.periods.filter(p => p.to > nowLocal) };
}

async function generate(
	input: ReturnType<typeof buildBriefingInput>,
	normal: ClimateNormal | null,
	now: Date
): Promise<Briefing> {
	const model = claudeModel();
	const message = await claude().beta.messages.parse(
		{
			model,
			max_tokens: 8000,
			system: SYSTEM,
			output_config: { effort: 'low', format: betaZodOutputFormat(BriefingOutput) },
			messages: [{ role: 'user', content: JSON.stringify(input.data) }],
			...fallbackParams(model),
		},
		{ signal: AbortSignal.timeout(TIMEOUT_MS) }
	);

	const output = message.parsed_output;
	if (message.stop_reason !== 'end_turn' || !output) {
		throw new UnusableAnswerError(`briefing interrotto: ${message.stop_reason}`);
	}

	const texts = new Map(output.periods.map(p => [p.id, p.text]));
	const { data } = input;
	return {
		generated_at: now.toISOString(),
		title: output.title,
		day: output.day,
		comparison: data.media_climatica ? output.comparison : null,
		reliability: output.reliability,
		// Numeri e livelli vengono dal backend; del modello si prende solo il testo.
		periods: input.periods.flatMap(p => {
			const text = texts.get(p.id);
			return text ? [{ ...p, text }] : [];
		}),
		air: data.aria ? output.air : null,
		sources: data.accordo_fonti ? output.sources : null,
		alerts: output.alerts.flatMap(a => {
			const alert = input.alerts[Number(a.id.slice(1)) - 1];
			return alert ? [{ id: alert.id, explanation: a.explanation, advice: a.advice }] : [];
		}),
		normal,
	};
}

/** Richieste uguali arrivate insieme condividono la stessa generazione. */
const inFlight = new Map<string, Promise<Briefing>>();

export async function getBriefing(lat: number, lon: number, now: Date = new Date()): Promise<Briefing> {
	const forecast = await getSmartForecast(lat, lon);
	const nowLocal = localIso(now, forecast.utc_offset_seconds ?? 0);
	const key = briefingKey(lat, lon, nowLocal.slice(0, 10), forecast.alerts ?? []);

	const cached = await getCached<Briefing>(key);
	if (cached) return withoutPastPeriods(cached.payload, nowLocal);

	const pending = inFlight.get(key);
	if (pending) return pending;

	const task = (async () => {
		const remaining = await consumeQuota('briefing', envLimit('AI_BRIEFING_DAILY_LIMIT', DEFAULT_DAILY_LIMIT));
		if (remaining === null) throw new DailyLimitError('limite giornaliero dei testi raggiunto');

		const [normal, accuracy] = await Promise.all([
			// Il confronto è un di più: senza archivio il testo esce lo stesso.
			Promise.race([
				getClimateNormal(lat, lon, nowLocal.slice(5, 10)).catch(() => null),
				new Promise<null>(resolve => setTimeout(resolve, NORMAL_TIMEOUT_MS, null).unref()),
			]),
			getAccuracyReport().catch(() => []),
		]);
		const briefing = await generate(buildBriefingInput(forecast, normal, accuracy, now), normal, now);
		await setCached(key, briefing, new Date(now.getTime() + CACHE_HOURS * 3_600_000));
		return briefing;
	})();

	inFlight.set(key, task);
	try {
		return await task;
	} finally {
		inFlight.delete(key);
	}
}

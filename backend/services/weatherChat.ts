import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod';
import { getSmartForecast } from '../engine/smartEngine';
import { buildPeriods, localIso, toLocal } from '../utils/reliability';
import {
	ARCHIVE_FIRST_YEAR,
	MAX_HISTORY_DAYS,
	fetchHistoricalDays,
	fetchSameDayAcrossYears,
	getClimateNormal,
	isRealDate,
	searchPlace,
} from './climate';
import { STYLE_RULES, UnusableAnswerError, claude, claudeModel, fallbackParams } from './claude';

/**
 * Domande aperte: «nel 1985 oggi com'era il tempo a Rimini?».
 *
 * Claude non risponde a memoria: ha quattro strumenti in sola lettura e ogni
 * numero viene da lì. Il server non conserva la conversazione, la manda l'app
 * a ogni domanda.
 */

const TIMEOUT_MS = 50_000;
const MAX_ITERATIONS = 6;
/** Anni confrontabili in una richiesta: ognuno è una chiamata all'archivio. */
const MAX_YEARS = 40;

export interface ChatTurn {
	role: 'user' | 'assistant';
	text: string;
}

export interface ChatContext {
	lat: number;
	lon: number;
	place: string | null;
	/** Fuso del telefono: decide che giorno è «oggi» per chi domanda. */
	utcOffsetSeconds: number;
}

const SYSTEM = `Sei l'assistente di Smart Meteo e rispondi a domande su meteo, clima, aria, mare e attività all'aperto.

${STYLE_RULES}

Ogni numero su un luogo o una data deve venire da uno strumento chiamato in questa conversazione, mai dalla memoria. Quando ti servono più dati, chiedili insieme.
Se la domanda nomina una località diversa da quella sullo schermo, trovala con cerca_localita e, se i risultati sono ambigui, scegli il più plausibile e di' quale hai scelto.
Lo storico è la rianalisi ERA5, dal ${ARCHIVE_FIRST_YEAR} a pochi giorni fa: una ricostruzione su griglia e non la misura di una stazione. Dillo in poche parole quando dai valori storici, e ricorda che picchi e temporali locali possono sfuggire.
La previsione arriva a pochi giorni. Oltre, non inventare: offri la media climatica del periodo e chiamala così.
Per consigli su corsa, bucato, irrigazione o cielo usa gli indici della previsione e indica l'orario migliore e il motivo. Per le allerte rimanda sempre al bollettino ufficiale.
Rispondi prima alla domanda, in 2-5 frasi. Se non c'entra col meteo, dillo in una frase.`;

const lat = z.number().min(-90).max(90).describe('Latitudine');
const lon = z.number().min(-180).max(180).describe('Longitudine');

/** La previsione ridotta a ciò che serve per rispondere. */
export function compactForecast(forecast: any, now: Date) {
	const offset = forecast.utc_offset_seconds ?? 0;
	const nowLocal = localIso(now, offset);
	const today = nowLocal.slice(0, 10);
	const { air_quality: air, wind_speed: wind, wind_gust: gust, ...current } = forecast.current ?? {};
	const toKmh = (v: unknown) => (typeof v === 'number' ? Math.round(v * 3.6) : null);

	return {
		ora_locale: nowLocal,
		adesso: { ...current, vento_kmh: toKmh(wind), raffiche_kmh: toKmh(gust), aria: air ?? null },
		prossime_48_ore: buildPeriods(forecast.hourly ?? [], nowLocal, forecast.confidence?.level ?? null),
		ore: (forecast.hourly ?? [])
			.filter((h: any) => h.time.slice(0, 13) >= nowLocal.slice(0, 13))
			.slice(0, 48)
			.map((h: any) => ({
				ora: h.time.slice(0, 16),
				temp: h.temp,
				pioggia_prob: h.precipitation_prob,
				pioggia_mm: h.precipitation_mm ?? null,
				vento_kmh: toKmh(h.wind_speed),
				raffiche_kmh: toKmh(h.wind_gust),
				uv: h.uv_index ?? null,
			})),
		giorni: (forecast.daily ?? []).filter((d: any) => d.date?.slice(0, 10) >= today),
		attivita: forecast.activities ?? null,
		orto: forecast.garden ?? null,
		neve: forecast.snow ?? null,
		mare: forecast.sea ?? null,
		cielo: forecast.sky ?? null,
		pollini: forecast.pollen ?? null,
		sole_e_luna: forecast.astronomy ?? null,
		accordo_fonti: forecast.confidence ?? null,
		allerte: (forecast.alerts ?? []).map((a: any) => ({
			evento: a.event ?? a.headline ?? null,
			gravita: a.severity,
			dal: toLocal(a.effectiveTime, offset),
			al: toLocal(a.expireTime, offset),
			testo: a.description?.slice(0, 800) ?? null,
		})),
	};
}

export async function runHistory(args: {
	lat: number;
	lon: number;
	data_inizio: string;
	data_fine: string;
}): Promise<string> {
	const { data_inizio: start, data_fine: end } = args;
	if (!isRealDate(start) || !isRealDate(end)) throw new Error('Data inesistente: usa AAAA-MM-GG');
	if (start < `${ARCHIVE_FIRST_YEAR}-01-01`) throw new Error(`L'archivio parte dal ${ARCHIVE_FIRST_YEAR}`);
	if (end < start) throw new Error('data_fine viene prima di data_inizio');
	if (end >= new Date().toISOString().slice(0, 10)) throw new Error('Solo giorni passati: per il futuro usa previsione');
	const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
	if (days > MAX_HISTORY_DAYS) throw new Error(`Al massimo ${MAX_HISTORY_DAYS} giorni per volta`);

	const rows = await fetchHistoricalDays(args.lat, args.lon, start, end);
	return rows.length
		? JSON.stringify(rows)
		: "Nessun dato per queste date. L'archivio ha qualche giorno di ritardo.";
}

export async function runSameDay(args: {
	lat: number;
	lon: number;
	mese_giorno: string;
	dal_anno?: number | undefined;
	al_anno?: number | undefined;
}): Promise<string> {
	// Il 2000 è bisestile: il 29 febbraio è una data valida.
	if (!isRealDate(`2000-${args.mese_giorno}`)) throw new Error('mese_giorno non valido: usa MM-GG');
	const normal = await getClimateNormal(args.lat, args.lon, args.mese_giorno).catch(() => null);
	if (args.dal_anno === undefined || args.al_anno === undefined) {
		return JSON.stringify({ media_climatica: normal });
	}
	const from = Math.max(ARCHIVE_FIRST_YEAR, args.dal_anno);
	const to = Math.min(new Date().getUTCFullYear(), args.al_anno);
	if (to < from) throw new Error('Intervallo di anni non valido');
	if (to - from + 1 > MAX_YEARS) throw new Error(`Al massimo ${MAX_YEARS} anni per volta`);

	const rows = await fetchSameDayAcrossYears(args.lat, args.lon, args.mese_giorno, from, to);
	return JSON.stringify({
		media_climatica: normal,
		anni: rows.flatMap(r => r.days),
		anni_senza_dati: rows.filter(r => r.days.length === 0).map(r => r.year),
	});
}

function chatTools() {
	return [
		betaZodTool({
			name: 'cerca_localita',
			description: 'Trova le coordinate di una località dal nome. Da usare quando la domanda nomina un luogo.',
			inputSchema: z.object({ nome: z.string().min(2).max(80) }),
			run: async ({ nome }) => {
				const places = await searchPlace(nome);
				return places.length ? JSON.stringify(places) : 'Nessuna località trovata con questo nome.';
			},
		}),
		betaZodTool({
			name: 'previsione',
			description:
				'Condizioni attuali e previsione aggregata: ore, giorni, aria, allerte, mare, neve, orto e indici per le attività.',
			inputSchema: z.object({ lat, lon }),
			run: async args =>
				JSON.stringify(compactForecast(await getSmartForecast(args.lat, args.lon), new Date())),
		}),
		betaZodTool({
			name: 'storico_giorni',
			description: `Il tempo di giorni passati, dal ${ARCHIVE_FIRST_YEAR}. Fino a ${MAX_HISTORY_DAYS} giorni consecutivi.`,
			inputSchema: z.object({
				lat,
				lon,
				data_inizio: z.string().describe('AAAA-MM-GG'),
				data_fine: z.string().describe('AAAA-MM-GG, uguale a data_inizio per un giorno solo'),
			}),
			run: runHistory,
		}),
		betaZodTool({
			name: 'stesso_giorno_negli_anni',
			description:
				'Media climatica 1991-2020 di una data e, se indichi gli anni, i valori di quel giorno anno per anno. Per «di solito», «il più caldo», «è normale?».',
			inputSchema: z.object({
				lat,
				lon,
				mese_giorno: z.string().describe('MM-GG'),
				dal_anno: z.number().int().optional(),
				al_anno: z.number().int().optional().describe(`Al massimo ${MAX_YEARS} anni in tutto`),
			}),
			run: runSameDay,
		}),
	];
}

export async function answerQuestion(
	turns: ChatTurn[],
	context: ChatContext,
	now: Date = new Date()
): Promise<string> {
	const model = claudeModel();
	const situation = JSON.stringify({
		data_e_ora_di_chi_domanda: localIso(now, context.utcOffsetSeconds),
		localita_sullo_schermo: context.place,
		lat: context.lat,
		lon: context.lon,
	});

	const message = await claude().beta.messages.toolRunner(
		{
			model,
			max_tokens: 8000,
			max_iterations: MAX_ITERATIONS,
			// La conversazione non resta sui server dell'API fra un giro e l'altro.
			thread: false,
			cache_control: { type: 'ephemeral' },
			system: `${SYSTEM}\n\nSituazione: ${situation}`,
			output_config: { effort: 'low' },
			tools: chatTools(),
			messages: turns.map(t => ({ role: t.role, content: t.text })),
			...fallbackParams(model),
		},
		{ signal: AbortSignal.timeout(TIMEOUT_MS) }
	);

	const answer = message.content
		.flatMap(b => (b.type === 'text' ? [b.text] : []))
		.join('')
		.trim();
	if (message.stop_reason !== 'end_turn' || !answer) {
		throw new UnusableAnswerError(`risposta interrotta: ${message.stop_reason}`);
	}
	return answer;
}

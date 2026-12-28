import type { ConsensusResult } from './consensus';
import type { HourlyForecast } from '../types';
import { wmoText } from './wmo';

/**
 * Attendibilità della previsione a 48 ore, calcolata in codice.
 *
 * Claude racconta la previsione, ma non decide quanto è attendibile: un modello
 * linguistico scriverebbe «molto probabile» a orecchio. Qui ogni probabilità
 * diventa un termine secondo la scala dell'Organizzazione meteorologica
 * mondiale, e ogni fascia riceve un livello di fiducia con i suoi motivi.
 */

/**
 * Scala di probabilità della guida WMO sui servizi meteo pubblici, basata su
 * WMO/TD No. 1422 «Guidelines on Communicating Forecast Uncertainty».
 *
 * Ogni soglia è il minimo della fascia, in percentuale.
 */
const LIKELIHOOD_SCALE: { min: number; term: string }[] = [
	{ min: 99.5, term: 'praticamente certo' },
	{ min: 90, term: 'molto probabile' },
	{ min: 70, term: 'probabile' },
	{ min: 55, term: 'più probabile che no' },
	{ min: 45, term: 'una possibilità su due' },
	{ min: 30, term: 'possibile, ma meno probabile che no' },
	{ min: 10, term: 'poco probabile' },
	{ min: 1, term: 'molto poco probabile' },
	{ min: 0, term: 'praticamente escluso' },
];

export function likelihoodTerm(probability: number): string {
	const p = Math.min(100, Math.max(0, probability));
	return LIKELIHOOD_SCALE.find(s => p >= s.min)!.term;
}

export type ConfidenceLevel = 'alta' | 'media' | 'bassa';

/** Ampiezza della banda p10-p90 (°C) oltre cui la temperatura è incerta. */
export const BAND_WIDE = 3;
export const BAND_VERY_WIDE = 6;
/** Dal secondo giorno un disaccordo fra le fonti pesa di più. */
export const LONG_LEAD_HOURS = 24;

export interface ForecastPeriod {
	id: string;
	label: string;
	/** Ora locale della località, «YYYY-MM-DDTHH:00». `to` è escluso. */
	from: string;
	to: string;
	temp_min: number;
	temp_max: number;
	/** Scarto p10-p90 più ampio della fascia, °C. */
	temp_band: number | null;
	/** Probabilità oraria massima della fascia, %. */
	precipitation_prob: number | null;
	precipitation_term: string | null;
	precipitation_mm: number | null;
	snowfall_cm: number | null;
	wind_kmh: number | null;
	gust_kmh: number | null;
	storm_index: number | null;
	cloud_cover: number | null;
	conditions: string[];
	confidence: ConfidenceLevel;
	reasons: string[];
}

const BANDS = [
	{ start: 0, end: 6, name: 'notte' },
	{ start: 6, end: 12, name: 'mattina' },
	{ start: 12, end: 18, name: 'pomeriggio' },
	{ start: 18, end: 24, name: 'sera' },
];

const HOUR_MS = 3_600_000;

/** Ora locale della località come stringa «YYYY-MM-DDTHH:MM». */
export function localIso(now: Date, utcOffsetSeconds: number): string {
	return new Date(now.getTime() + utcOffsetSeconds * 1000).toISOString().slice(0, 16);
}

/** Un istante ISO in ora locale; se non si legge resta com'era. */
export function toLocal(iso: string, utcOffsetSeconds: number): string {
	const time = new Date(iso);
	return Number.isNaN(time.getTime()) ? iso : localIso(time, utcOffsetSeconds);
}

/** Le stringhe locali si confrontano fra loro: il fuso finto UTC si annulla. */
function parseLocal(time: string): number {
	return Date.parse(`${time.slice(0, 13)}:00:00Z`);
}

const DAY_NAMES = ['oggi', 'domani', 'dopodomani'];

function periodLabel(dayIndex: number, name: string): string {
	const day = DAY_NAMES[dayIndex] ?? 'dopodomani';
	// La notte appartiene al giorno in cui finisce: «notte fra oggi e domani»
	// si legge meglio di «domani notte», che per molti è quella dopo.
	if (name === 'notte') {
		if (dayIndex === 0) return 'Questa notte';
		return `Notte fra ${DAY_NAMES[dayIndex - 1]} e ${day}`;
	}
	if (dayIndex === 0) return name === 'sera' ? 'Stasera' : `Oggi, ${name}`;
	return `${day[0]!.toUpperCase()}${day.slice(1)}, ${name}`;
}

const numbers = (values: (number | null | undefined)[]): number[] =>
	values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

const maxOf = (values: (number | null | undefined)[]): number | null => {
	const valid = numbers(values);
	return valid.length ? Math.max(...valid) : null;
};

const sumOf = (values: (number | null | undefined)[]): number | null => {
	const valid = numbers(values);
	return valid.length ? Number(valid.reduce((a, b) => a + b, 0).toFixed(1)) : null;
};

const meanOf = (values: (number | null | undefined)[]): number | null => {
	const valid = numbers(values);
	return valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null;
};

const kmh = (ms: number | null): number | null => (ms === null ? null : Math.round(ms * 3.6));

/** Alcune fonti mandano il codice WMO numerico al posto del testo. */
function conditionText(hour: HourlyForecast): string {
	const raw = String(hour.condition_text ?? hour.condition_code ?? '');
	return /^\d+$/.test(raw) ? (wmoText(Number(raw)) ?? '') : raw.toLowerCase();
}

export function periodConfidence(input: {
	leadHours: number;
	tempBand: number | null;
	precipitationProb: number | null;
	stormIndex: number | null;
	consensus: ConsensusResult['level'] | null;
}): { level: ConfidenceLevel; reasons: string[] } {
	let doubts = 0;
	const reasons: string[] = [];

	if (input.tempBand !== null && input.tempBand > BAND_WIDE) {
		doubts += input.tempBand > BAND_VERY_WIDE ? 2 : 1;
		reasons.push(`gli scenari del modello differiscono fino a ${input.tempBand.toFixed(1)} °C`);
	}
	if (input.precipitationProb !== null && input.precipitationProb >= 30 && input.precipitationProb < 70) {
		doubts += 1;
		reasons.push('la pioggia è in bilico');
	}
	if (input.stormIndex !== null && input.stormIndex >= 50) {
		doubts += 1;
		reasons.push('dove cade un temporale si sa solo poche ore prima');
	}
	if (input.consensus === 'low') {
		doubts += 1;
		reasons.push('le fonti non concordano');
	} else if (input.consensus === 'medium' && input.leadHours >= LONG_LEAD_HOURS) {
		doubts += 1;
		reasons.push('oltre le 24 ore, con fonti solo in parte concordi');
	}

	return { level: doubts === 0 ? 'alta' : doubts === 1 ? 'media' : 'bassa', reasons };
}

/**
 * Divide le prossime 48 ore in fasce (notte, mattina, pomeriggio, sera).
 *
 * @param nowLocal ora locale della località, da `localIso`
 */
export function buildPeriods(
	hourly: HourlyForecast[],
	nowLocal: string,
	consensus: ConsensusResult['level'] | null
): ForecastPeriod[] {
	const start = parseLocal(nowLocal);
	const end = start + 48 * HOUR_MS;
	const midnight = Date.parse(`${nowLocal.slice(0, 10)}T00:00:00Z`);

	const upcoming = hourly
		.map(h => ({ ...h, at: parseLocal(h.time) }))
		.filter(h => h.at >= start && h.at < end && Number.isFinite(h.temp));

	const periods: ForecastPeriod[] = [];
	for (let day = 0; day <= 2; day++) {
		for (const band of BANDS) {
			const from = midnight + (day * 24 + band.start) * HOUR_MS;
			const to = midnight + (day * 24 + band.end) * HOUR_MS;
			const hours = upcoming.filter(h => h.at >= from && h.at < to);
			// Un'ora sola di fascia non è una previsione: è l'adesso.
			if (hours.length < 2) continue;

			const temps = hours.map(h => h.temp);
			const bands = hours.map(h =>
				typeof h.temp_p10 === 'number' && typeof h.temp_p90 === 'number'
					? h.temp_p90 - h.temp_p10
					: null
			);
			const tempBand = maxOf(bands);
			const prob = maxOf(hours.map(h => h.precipitation_prob));
			const storm = maxOf(hours.map(h => h.storm_index));
			const confidence = periodConfidence({
				leadHours: (hours[0]!.at - start) / HOUR_MS,
				tempBand,
				precipitationProb: prob,
				stormIndex: storm,
				consensus,
			});

			periods.push({
				id: `${day}-${band.name}`,
				label: periodLabel(day, band.name),
				from: new Date(Math.max(from, start)).toISOString().slice(0, 16),
				to: new Date(Math.min(to, end)).toISOString().slice(0, 16),
				temp_min: Math.min(...temps),
				temp_max: Math.max(...temps),
				temp_band: tempBand === null ? null : Number(tempBand.toFixed(1)),
				precipitation_prob: prob === null ? null : Math.round(prob),
				precipitation_term: prob === null ? null : likelihoodTerm(prob),
				precipitation_mm: sumOf(hours.map(h => h.precipitation_mm)),
				snowfall_cm: sumOf(hours.map(h => h.snowfall_cm)),
				wind_kmh: kmh(maxOf(hours.map(h => h.wind_speed))),
				gust_kmh: kmh(maxOf(hours.map(h => h.wind_gust))),
				storm_index: storm,
				cloud_cover: meanOf(hours.map(h => h.cloud_cover)),
				conditions: [...new Set(hours.map(conditionText).filter(Boolean))],
				confidence: confidence.level,
				reasons: confidence.reasons,
			});
		}
	}
	return periods;
}

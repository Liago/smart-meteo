import axios from 'axios';
import { wmoText } from '../utils/wmo';
import { getCached, setCached } from './aiStore';

/**
 * Il tempo del passato, da Open-Meteo Archive (ERA5), senza chiave.
 *
 * È lo stesso archivio che verifica le fonti in `observations.ts`, qui sui
 * valori giornalieri. ERA5 è una **rianalisi**: ricostruisce il tempo su una
 * griglia di chilometri, non è il termometro di una stazione. I massimi e gli
 * episodi molto locali escono smussati, e chi risponde all'utente deve dirlo.
 */

const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const TIMEOUT_MS = 8000;

export const ARCHIVE_FIRST_YEAR = 1940;
/** Trentennio climatico di riferimento della WMO. */
export const NORMAL_FROM = 1991;
export const NORMAL_TO = 2020;
/** Giorni prima e dopo la data: una data sola su 30 anni è troppo rumorosa. */
const HALF_WINDOW = 5;
/** Sotto questo numero di anni una media climatica non si chiama così. */
const MIN_NORMAL_YEARS = 20;
export const MAX_HISTORY_DAYS = 31;

const DAY_MS = 86_400_000;

export interface HistoricalDay {
	date: string;
	temp_max: number | null;
	temp_min: number | null;
	precipitation_mm: number | null;
	snowfall_cm: number | null;
	wind_max_kmh: number | null;
	gust_max_kmh: number | null;
	sunshine_hours: number | null;
	condition: string | null;
}

export interface ClimateNormal {
	period: string;
	years: number;
	temp_max: number;
	temp_min: number;
	/** Quota di giorni con almeno 1 mm, %. */
	wet_days_percent: number | null;
}

export interface Place {
	name: string;
	region: string | null;
	country: string | null;
	lat: number;
	lon: number;
}

const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

const num = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Data ISO reale: «2023-02-30» ha la forma giusta ma non esiste. */
export function isRealDate(date: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
	const time = Date.parse(`${date}T00:00:00Z`);
	return Number.isFinite(time) && isoDay(time) === date;
}

export async function fetchHistoricalDays(
	lat: number,
	lon: number,
	startDate: string,
	endDate: string
): Promise<HistoricalDay[]> {
	const response = await axios.get(ARCHIVE_URL, {
		timeout: TIMEOUT_MS,
		params: {
			latitude: lat,
			longitude: lon,
			start_date: startDate,
			end_date: endDate,
			daily: [
				'weather_code',
				'temperature_2m_max',
				'temperature_2m_min',
				'precipitation_sum',
				'snowfall_sum',
				'wind_speed_10m_max',
				'wind_gusts_10m_max',
				'sunshine_duration',
			].join(','),
			timezone: 'auto',
		},
	});

	const daily = response.data?.daily;
	if (!Array.isArray(daily?.time)) return [];

	return daily.time
		.map((date: string, i: number): HistoricalDay => {
			const sunshine = num(daily.sunshine_duration?.[i]);
			return {
				date,
				temp_max: num(daily.temperature_2m_max?.[i]),
				temp_min: num(daily.temperature_2m_min?.[i]),
				precipitation_mm: num(daily.precipitation_sum?.[i]),
				snowfall_cm: num(daily.snowfall_sum?.[i]),
				wind_max_kmh: num(daily.wind_speed_10m_max?.[i]),
				gust_max_kmh: num(daily.wind_gusts_10m_max?.[i]),
				sunshine_hours: sunshine === null ? null : Number((sunshine / 3600).toFixed(1)),
				condition: wmoText(num(daily.weather_code?.[i])),
			};
		})
		// I giorni non ancora prodotti dall'archivio arrivano come righe vuote.
		.filter((d: HistoricalDay) => d.temp_max !== null || d.temp_min !== null);
}

/**
 * Lo stesso giorno del calendario in più anni.
 *
 * Una richiesta breve per anno, cinque alla volta: chiedere i trent'anni
 * interi in un colpo solo peserebbe come centinaia di chiamate sulla quota di
 * Open-Meteo, la stessa da cui passano le previsioni.
 */
export async function fetchSameDayAcrossYears(
	lat: number,
	lon: number,
	monthDay: string,
	fromYear: number,
	toYear: number,
	halfWindow = 0
): Promise<{ year: number; days: HistoricalDay[] }[]> {
	const years = Array.from({ length: toYear - fromYear + 1 }, (_, i) => fromYear + i);
	const out: { year: number; days: HistoricalDay[] }[] = [];

	for (let i = 0; i < years.length; i += 5) {
		const chunk = await Promise.all(
			years.slice(i, i + 5).map(async year => {
				const date = `${year}-${monthDay}`;
				// Il 29 febbraio esiste un anno su quattro. Per le medie si centra
				// sul 28; per il giorno esatto l'anno si salta.
				const centre = isRealDate(date) ? date : halfWindow > 0 ? `${year}-02-28` : null;
				if (!centre) return { year, days: [] };
				const time = Date.parse(`${centre}T00:00:00Z`);
				try {
					const days = await fetchHistoricalDays(
						lat,
						lon,
						isoDay(time - halfWindow * DAY_MS),
						isoDay(time + halfWindow * DAY_MS)
					);
					return { year, days };
				} catch (err: any) {
					console.warn(`[Climate] Anno ${year} non disponibile: ${err.message}`);
					return { year, days: [] };
				}
			})
		);
		out.push(...chunk);
		// Il primo gruppo tutto vuoto vuol dire archivio irraggiungibile:
		// insistere altri venticinque anni allungherebbe solo l'attesa.
		if (i === 0 && chunk.length === 5 && chunk.every(c => c.days.length === 0) && halfWindow > 0) break;
	}
	return out;
}

const mean = (values: number[]): number =>
	Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1));

/** Media 1991-2020 attorno a una data («MM-DD»), o null se i dati non bastano. */
export async function getClimateNormal(
	lat: number,
	lon: number,
	monthDay: string
): Promise<ClimateNormal | null> {
	const key = `normal:v1:${lat.toFixed(1)}:${lon.toFixed(1)}:${monthDay}`;
	const cached = await getCached<ClimateNormal>(key);
	if (cached) return cached.payload;

	const rows = await fetchSameDayAcrossYears(lat, lon, monthDay, NORMAL_FROM, NORMAL_TO, HALF_WINDOW);
	const valid = rows.filter(r => r.days.length > 0);
	if (valid.length < MIN_NORMAL_YEARS) return null;

	const days = valid.flatMap(r => r.days);
	const max = days.map(d => d.temp_max).filter((v): v is number => v !== null);
	const min = days.map(d => d.temp_min).filter((v): v is number => v !== null);
	const rain = days.map(d => d.precipitation_mm).filter((v): v is number => v !== null);
	if (!max.length || !min.length) return null;

	const normal: ClimateNormal = {
		period: `${NORMAL_FROM}-${NORMAL_TO}`,
		years: valid.length,
		temp_max: mean(max),
		temp_min: mean(min),
		wet_days_percent: rain.length
			? Math.round((rain.filter(v => v >= 1).length / rain.length) * 100)
			: null,
	};
	await setCached(key, normal, null);
	return normal;
}

export async function searchPlace(name: string): Promise<Place[]> {
	const response = await axios.get(GEOCODING_URL, {
		timeout: TIMEOUT_MS,
		params: { name, count: 5, language: 'it', format: 'json' },
	});
	const results = response.data?.results;
	if (!Array.isArray(results)) return [];
	return results.map((r: any) => ({
		name: r.name,
		region: r.admin1 ?? null,
		country: r.country ?? null,
		lat: r.latitude,
		lon: r.longitude,
	}));
}

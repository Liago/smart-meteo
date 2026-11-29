import type { AccuracyResponse, ForecastResponse, SourcesResponse, WeatherSource, WeatherAlert } from './types';
import { createClient } from './supabase/client';

// In produzione: NEXT_PUBLIC_API_URL = URL del backend Netlify (es: https://smart-meteo-api.netlify.app)
// In sviluppo: http://localhost:3000 (Express server locale)
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
	const supabase = createClient();
	const { data: { session } } = await supabase.auth.getSession();

	const headers = new Headers(options?.headers);
	if (session?.access_token) {
		headers.set('Authorization', `Bearer ${session.access_token}`);
	}

	const res = await fetch(url, {
		...options,
		headers,
	});

	if (!res.ok) {
		const body = await res.json().catch(() => ({}));
		throw new Error(body.error || `Request failed: ${res.status}`);
	}
	return res.json();
}

export async function getForecast(lat: number, lon: number): Promise<ForecastResponse> {
	return fetchJSON<ForecastResponse>(
		`${API_BASE}/api/forecast?lat=${lat}&lon=${lon}`
	);
}

export async function getSources(): Promise<SourcesResponse> {
	return fetchJSON<SourcesResponse>(`${API_BASE}/api/sources`);
}

/**
 * Errore medio di ogni fonte contro le temperature osservate (lettura pubblica).
 * È il dato che spiega perché una fonte pesa più di un'altra.
 */
export async function getAccuracy(): Promise<AccuracyResponse> {
	return fetchJSON<AccuracyResponse>(`${API_BASE}/api/accuracy`);
}

export async function toggleSource(id: string, active: boolean): Promise<{ source: WeatherSource }> {
	return fetchJSON<{ source: WeatherSource }>(
		`${API_BASE}/api/sources/${encodeURIComponent(id)}`,
		{
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ active }),
		}
	);
}

export async function getHealth(): Promise<{
	status: string;
	timestamp: string;
	version: string;
	build: number;
}> {
	return fetchJSON(`${API_BASE}/api/health`);
}

/**
 * Versione del backend interrogato.
 *
 * Web e backend hanno lo stesso `version.json` ma due deploy indipendenti
 * (Vercel e Netlify): possono essere disallineati per qualche minuto dopo un
 * rilascio, o per mesi se uno dei due fallisce in silenzio. Il client
 * dichiara la propria versione da `lib/version.ts`; questa serve a leggere
 * quella dell'altro lato quando le due non tornano.
 */
export async function getVersion(): Promise<{
	service: string;
	version: string;
	build: number;
	full: string;
}> {
	return fetchJSON(`${API_BASE}/api/version`);
}

export async function getActiveAlerts(lat: number, lon: number): Promise<{ alerts: WeatherAlert[] }> {
	return fetchJSON<{ alerts: WeatherAlert[] }>(
		`${API_BASE}/api/alerts/active?lat=${lat}&lon=${lon}`
	);
}

// SWR fetcher helpers
export const forecastFetcher = ([, lat, lon]: [string, number, number]) => getForecast(lat, lon);
export const sourcesFetcher = () => getSources();

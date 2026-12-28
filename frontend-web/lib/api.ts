import type { AccuracyResponse, Briefing, ChatAnswer, ChatTurn, ForecastResponse, SourcesResponse, WeatherSource, WeatherAlert } from './types';
import { createClient } from './supabase/client';

// In produzione: NEXT_PUBLIC_API_URL = URL del backend Netlify (es: https://smart-meteo-api.netlify.app)
// In sviluppo: http://localhost:3000 (Express server locale)
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/** Errore dell'API: il codice stabile accanto al messaggio, quando c'è. */
export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly code?: string
	) {
		super(message);
		this.name = 'ApiError';
	}
}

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
		throw new ApiError(body.error || `Request failed: ${res.status}`, res.status, body.code);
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

/** Se Claude è configurato sul backend: senza, le sue funzioni non si mostrano. */
export async function getAiStatus(): Promise<{ enabled: boolean }> {
	return fetchJSON(`${API_BASE}/api/ai/status`);
}

/** I testi di Claude sulla previsione, in cache sul backend. */
export async function getBriefing(lat: number, lon: number): Promise<Briefing> {
	return fetchJSON<Briefing>(`${API_BASE}/api/ai/briefing?lat=${lat}&lon=${lon}`);
}

/** Una domanda aperta. Serve l'accesso: il token lo aggiunge `fetchJSON`. */
export async function askClaude(
	messages: ChatTurn[],
	place: { lat: number; lon: number; name: string | null }
): Promise<ChatAnswer> {
	return fetchJSON<ChatAnswer>(`${API_BASE}/api/ai/chat`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			lat: place.lat,
			lon: place.lon,
			place: place.name?.slice(0, 80) ?? null,
			// Decide che giorno è «oggi» per chi domanda.
			utcOffsetSeconds: -new Date().getTimezoneOffset() * 60,
			messages,
		}),
		// Poco più dei 60 secondi della funzione sul server.
		signal: AbortSignal.timeout(65_000),
	});
}

// SWR fetcher helpers
export const forecastFetcher = ([, lat, lon]: [string, number, number]) => getForecast(lat, lon);
export const sourcesFetcher = () => getSources();

import { ApiError } from './api';
import type { BriefingPeriod, ChatTurn } from './types';

/**
 * La parte pura delle funzioni di Claude: parole degli errori, finestra della
 * conversazione, testi delle fasce. È la stessa logica dell'app iOS
 * (`ClaudeService.swift`, `BriefingText`), così le due dicono le stesse cose.
 */

export const MAX_QUESTION_CHARS = 500;
/** Il backend accetta al massimo 11 messaggi, il primo dell'utente. */
const MAX_TURNS = 11;
/** Sotto questa soglia le raffiche non cambiano i programmi di nessuno. */
const NOTABLE_GUST_KMH = 40;

/** L'errore in parole per chi legge: il backend manda un codice stabile. */
export function claudeErrorMessage(error: unknown): string {
	const timeout = 'La risposta ha richiesto troppo tempo. Riprova, magari con una domanda più semplice.';
	if (error instanceof ApiError) {
		if (error.status === 401) return 'La sessione è scaduta. Accedi di nuovo.';
		if (error.code === 'daily_limit') return 'Il limite di domande per oggi è stato raggiunto. Riprova domani.';
		if (error.code === 'not_configured') return 'Le domande a Claude non sono ancora attive.';
		if (error.code === 'timeout' || error.status === 504) return timeout;
	}
	if ((error as { name?: string } | null)?.name === 'TimeoutError') return timeout;
	return 'Claude non risponde in questo momento. Riprova fra poco.';
}

/** Gli ultimi messaggi, a partire da una domanda. */
export function chatWindow(turns: ChatTurn[]): ChatTurn[] {
	const last = turns.slice(-MAX_TURNS);
	const first = last.findIndex((t) => t.role === 'user');
	return first < 0 ? [] : last.slice(first);
}

export function chatSuggestions(place: string | null): string[] {
	return [
		`Nel 1985 oggi com'era il tempo${place ? ` a ${place}` : ' qui'}?`,
		'La temperatura di oggi è normale per il periodo?',
		'Quando conviene andare a correre domani?',
		'Posso stendere il bucato oggi?',
	];
}

/** «8° / 14° · pioggia 80% · raffiche 55 km/h» */
export function periodNumbers(period: BriefingPeriod): string {
	const parts = [`${Math.round(period.temp_min)}° / ${Math.round(period.temp_max)}°`];
	if (period.precipitation_prob != null) parts.push(`pioggia ${Math.round(period.precipitation_prob)}%`);
	if (period.gust_kmh != null && period.gust_kmh >= NOTABLE_GUST_KMH) {
		parts.push(`raffiche ${Math.round(period.gust_kmh)} km/h`);
	}
	return parts.join(' · ');
}

/** I motivi della fiducia in una frase; null se non ce ne sono. */
export function periodReasons(period: BriefingPeriod): string | null {
	if (period.reasons.length === 0) return null;
	const text = period.reasons.join('; ');
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

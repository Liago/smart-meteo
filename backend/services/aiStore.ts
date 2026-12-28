import { supabase } from './supabase';

/** Cache e contatori di Claude su Supabase (migrazione 025). */

export interface CacheEntry<T> {
	payload: T;
	expiresAt: string | null;
}

/** Una cache che non risponde vale come vuota: decide poi il contatore. */
export async function getCached<T>(key: string): Promise<CacheEntry<T> | null> {
	const { data, error } = await supabase
		.from('ai_cache')
		.select('payload, expires_at')
		.eq('key', key)
		.maybeSingle();

	if (error) {
		console.warn(`[AI] Lettura cache fallita: ${error.message}`);
		return null;
	}
	if (!data) return null;
	if (data.expires_at && Date.parse(data.expires_at) <= Date.now()) return null;
	return { payload: data.payload as T, expiresAt: data.expires_at };
}

/** @param expiresAt null = non scade */
export async function setCached(key: string, payload: unknown, expiresAt: Date | null): Promise<void> {
	const { error } = await supabase.from('ai_cache').upsert({
		key,
		payload,
		expires_at: expiresAt?.toISOString() ?? null,
		created_at: new Date().toISOString(),
	});
	if (error) console.warn(`[AI] Scrittura cache fallita: ${error.message}`);

	// Si pulisce scrivendo: niente cron per una tabella di poche righe.
	await supabase.from('ai_cache').delete().lt('expires_at', new Date().toISOString());
}

export class QuotaUnavailableError extends Error {}

/**
 * Prenota una richiesta. Restituisce quante ne restano, o null se il limite è
 * raggiunto.
 *
 * Se il contatore non risponde solleva, e la richiesta non parte: lasciar
 * passare senza contare vorrebbe dire spendere senza un tetto.
 */
export async function consumeQuota(bucket: string, limit: number): Promise<number | null> {
	const { data, error } = await supabase.rpc('consume_ai_quota', {
		p_bucket: bucket,
		p_limit: limit,
	});
	if (error || typeof data !== 'number') {
		throw new QuotaUnavailableError(error?.message ?? 'risposta non valida del contatore');
	}
	return data < 0 ? null : limit - data;
}

'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { InsightId } from './dashboard';

/**
 * Le schede di «Per te» che l'utente ha spento.
 *
 * Si salvano quelle spente e non quelle accese: una scheda aggiunta in un
 * rilascio futuro deve comparire da sola, non restare nascosta a chi aveva
 * scelto prima che esistesse. Vivono in `localStorage` come la potenza
 * dell'impianto fotovoltaico, e per la stessa ragione: nella richiesta
 * frammenterebbero la cache della previsione per utente.
 *
 * L'ordine non è una preferenza: lo decide la rilevanza di oggi
 * (`rankInsights`). Un ordine fisso scelto a luglio metterebbe i pollini sopra
 * la gelata a gennaio.
 */

export const FOR_YOU_KEY = 'smart-meteo-perte-hidden';

/** Nome e senso di ogni scheda, per l'elenco «Personalizza». */
export const INSIGHT_INFO: Record<InsightId, { label: string; description: string }> = {
	snow: { label: 'Neve e gelo', description: 'Quota neve, neve al suolo, rischio di gelate' },
	air: { label: 'Qualità dell’aria', description: 'Indice e inquinanti principali' },
	pollen: { label: 'Pollini', description: 'Specie presenti e picco del giorno' },
	sea: { label: 'Mare', description: 'Onde, stato del mare, temperatura dell’acqua' },
	garden: { label: 'Orto e giardino', description: 'Se annaffiare stasera e se si può seminare' },
	activities: { label: 'Buona giornata per…', description: 'Corsa, bicicletta, bucato fuori' },
	sky: { label: 'Cielo', description: 'Qualità del tramonto e osservazione delle stelle' },
	solar: { label: 'Fotovoltaico', description: 'Produzione stimata del tuo impianto' },
};

export const INSIGHT_ORDER: InsightId[] = ['snow', 'air', 'pollen', 'sea', 'garden', 'activities', 'sky', 'solar'];

const EMPTY: InsightId[] = [];

// `useSyncExternalStore` vuole lo stesso riferimento finché il valore non
// cambia: si tiene in memoria l'ultima stringa letta e la sua lista.
let lastRaw: string | null = null;
let lastList: InsightId[] = EMPTY;

function read(): InsightId[] {
	let raw: string | null = null;
	try {
		raw = window.localStorage.getItem(FOR_YOU_KEY);
	} catch {
		raw = null;
	}
	if (raw === lastRaw) return lastList;
	lastRaw = raw;
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		lastList = Array.isArray(parsed)
			? parsed.filter((id): id is InsightId => INSIGHT_ORDER.includes(id as InsightId))
			: EMPTY;
	} catch {
		lastList = EMPTY;
	}
	return lastList;
}

type Listener = () => void;
let listeners: Listener[] = [];

function subscribe(listener: Listener): () => void {
	listeners = [...listeners, listener];
	window.addEventListener('storage', listener);
	return () => {
		listeners = listeners.filter((l) => l !== listener);
		window.removeEventListener('storage', listener);
	};
}

export function useHiddenInsights(): [InsightId[], (id: InsightId, visible: boolean) => void] {
	const hidden = useSyncExternalStore(subscribe, read, () => EMPTY);

	const setVisible = useCallback((id: InsightId, visible: boolean) => {
		const current = read();
		const next = visible ? current.filter((h) => h !== id) : [...new Set([...current, id])];
		try {
			window.localStorage.setItem(FOR_YOU_KEY, JSON.stringify(next));
		} catch {
			// Navigazione privata: la scelta non sopravvive, ma la pagina non si rompe.
			lastRaw = JSON.stringify(next);
			lastList = next;
		}
		for (const l of listeners) l();
	}, []);

	return [hidden, setVisible];
}

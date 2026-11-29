'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { THEME_KEY } from './theme-boot';

/**
 * Aspetto dell'app: segue il sistema oppure forza chiaro o scuro.
 *
 * La scelta vive in `localStorage` e arriva al CSS come `data-theme` su
 * <html>: senza attributo valgono le media query di `prefers-color-scheme`,
 * con l'attributo vince la scelta esplicita (vedi `globals.css`). Uno script
 * in `layout.tsx` scrive l'attributo prima del primo disegno, altrimenti chi
 * ha scelto lo scuro vedrebbe un lampo di chiaro a ogni caricamento.
 */

export type ThemeChoice = 'auto' | 'light' | 'dark';

export const THEME_OPTIONS: { id: ThemeChoice; label: string }[] = [
	{ id: 'auto', label: 'Sistema' },
	{ id: 'light', label: 'Chiaro' },
	{ id: 'dark', label: 'Scuro' },
];

function readChoice(): ThemeChoice {
	try {
		const value = window.localStorage.getItem(THEME_KEY);
		return value === 'light' || value === 'dark' ? value : 'auto';
	} catch {
		return 'auto';
	}
}

/** Applica la scelta al documento. Esportata per i test. */
export function applyTheme(choice: ThemeChoice): void {
	const root = document.documentElement;
	if (choice === 'auto') root.removeAttribute('data-theme');
	else root.setAttribute('data-theme', choice);
}

type Listener = () => void;
let listeners: Listener[] = [];

function subscribe(listener: Listener): () => void {
	listeners = [...listeners, listener];
	// Un'altra scheda che cambia tema si allinea anche qui.
	window.addEventListener('storage', listener);
	return () => {
		listeners = listeners.filter((l) => l !== listener);
		window.removeEventListener('storage', listener);
	};
}

export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
	const choice = useSyncExternalStore(subscribe, readChoice, () => 'auto' as ThemeChoice);

	const setChoice = useCallback((next: ThemeChoice) => {
		try {
			if (next === 'auto') window.localStorage.removeItem(THEME_KEY);
			else window.localStorage.setItem(THEME_KEY, next);
		} catch {
			// Navigazione privata: la scelta vale per questa pagina e basta.
		}
		applyTheme(next);
		for (const l of listeners) l();
	}, []);

	return [choice, setChoice];
}

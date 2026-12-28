'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { askClaude } from './api';
import { chatWindow, claudeErrorMessage } from './claude';
import { createClient } from './supabase/client';
import type { ChatTurn } from './types';

/** `undefined` finché la sessione non è stata letta, `null` da ospite. */
export function useUserId(): string | null | undefined {
	const [userId, setUserId] = useState<string | null | undefined>(undefined);
	const supabase = useMemo(() => createClient(), []);

	useEffect(() => {
		// Il primo evento, INITIAL_SESSION, arriva subito: non serve altro.
		const { data } = supabase.auth.onAuthStateChange((_event, session) => {
			setUserId(session?.user?.id ?? null);
		});
		return () => data.subscription.unsubscribe();
	}, [supabase]);

	return userId;
}

export const CONSENT_KEY = 'smart-meteo-claude-consent';

let consentListeners: (() => void)[] = [];
/** Per la navigazione privata, dove la scrittura può fallire. */
let consentInMemory = false;

function subscribeConsent(listener: () => void): () => void {
	consentListeners = [...consentListeners, listener];
	return () => {
		consentListeners = consentListeners.filter((l) => l !== listener);
	};
}

function readConsent(): boolean {
	try {
		return consentInMemory || window.localStorage.getItem(CONSENT_KEY) === 'true';
	} catch {
		return consentInMemory;
	}
}

/** Il consenso a mandare domanda e località ad Anthropic. */
export function useClaudeConsent(): [boolean, () => void] {
	const consented = useSyncExternalStore(subscribeConsent, readConsent, () => false);
	const accept = useCallback(() => {
		consentInMemory = true;
		try {
			window.localStorage.setItem(CONSENT_KEY, 'true');
		} catch {
			// Vale per questa visita.
		}
		for (const l of consentListeners) l();
	}, []);
	return [consented, accept];
}

export interface ChatPlace {
	lat: number;
	lon: number;
	name: string | null;
}

interface Conversation {
	/** Di chi è: su un computer condiviso non deve passare a chi accede dopo. */
	owner: string | null;
	turns: ChatTurn[];
	remaining: number | null;
	error: string | null;
}

export interface WeatherChatState {
	userId: string | null | undefined;
	turns: ChatTurn[];
	remaining: number | null;
	error: string | null;
	isAnswering: boolean;
	canRetry: boolean;
	send: (question: string, place: ChatPlace) => void;
	retry: (place: ChatPlace) => void;
	reset: () => void;
}

const empty = (owner: string | null): Conversation => ({ owner, turns: [], remaining: null, error: null });

/**
 * La conversazione. Vive nella pagina e non nel foglio, così chiudendolo o
 * cambiando sezione non si perde. Il server non la conserva.
 */
export function useWeatherChat(): WeatherChatState {
	const userId = useUserId();
	const owner = userId ?? null;
	const [stored, setStored] = useState<Conversation>(() => empty(null));
	const [isAnswering, setIsAnswering] = useState(false);
	/** Due clic nello stesso istante vedrebbero entrambi lo stato vecchio. */
	const busy = useRef(false);

	const conversation = stored.owner === owner ? stored : empty(owner);
	const { turns, remaining, error } = conversation;

	const ask = async (nextTurns: ChatTurn[], place: ChatPlace) => {
		if (busy.current || owner === null) return;
		busy.current = true;
		setIsAnswering(true);
		setStored({ owner, turns: nextTurns, remaining, error: null });
		try {
			const result = await askClaude(chatWindow(nextTurns), place);
			setStored({
				owner,
				turns: [...nextTurns, { role: 'assistant', text: result.answer }],
				remaining: result.remaining,
				error: null,
			});
		} catch (err) {
			setStored({ owner, turns: nextTurns, remaining, error: claudeErrorMessage(err) });
		} finally {
			busy.current = false;
			setIsAnswering(false);
		}
	};

	return {
		userId,
		turns,
		remaining,
		error,
		isAnswering,
		// Dopo un errore l'ultima domanda è rimasta senza risposta.
		canRetry: !isAnswering && error !== null && turns.at(-1)?.role === 'user',
		send: (question, place) => void ask([...turns, { role: 'user', text: question }], place),
		retry: (place) => void ask(turns, place),
		reset: () => {
			if (!busy.current) setStored(empty(owner));
		},
	};
}

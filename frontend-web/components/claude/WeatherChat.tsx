'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUp } from 'lucide-react';
import { MAX_QUESTION_CHARS, chatSuggestions } from '@/lib/claude';
import { useClaudeConsent, type ChatPlace, type WeatherChatState } from '@/lib/useWeatherChat';

interface WeatherChatProps {
	chat: WeatherChatState;
	place: ChatPlace;
}

/** Sotto questa soglia conviene sapere quante domande restano. */
const FEW_QUESTIONS = 5;

const muted = { color: 'var(--color-duet-muted)' };
const primary = 'dt-primary inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-[15px] font-semibold no-underline';
const primaryStyle = { background: 'var(--color-duet-accent)', color: 'var(--color-duet-surface)' };

function Gate({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
	return (
		<div className="flex flex-col items-start gap-3 py-2">
			<h3 className="m-0 text-lg font-semibold">{title}</h3>
			<p className="m-0 text-[15px] leading-relaxed" style={muted}>{children}</p>
			{action}
		</div>
	);
}

/** Le domande aperte: «Nel 1985 oggi com'era il tempo a Rimini?». */
export default function WeatherChat({ chat, place }: WeatherChatProps) {
	const [hasConsented, accept] = useClaudeConsent();

	if (chat.userId === undefined) {
		return <span className="skeleton block h-24 w-full" role="status" aria-label="Caricamento" />;
	}

	if (chat.userId === null) {
		return (
			<Gate
				title="Serve l'accesso"
				action={<Link href="/login" className={primary} style={primaryStyle}>Accedi</Link>}
			>
				Le domande a Claude sono riservate a chi ha un account, con un limite giornaliero.
			</Gate>
		);
	}

	// Prima del primo invio, non nelle note legali.
	if (!hasConsented) {
		return (
			<Gate
				title="Prima di iniziare"
				action={
					<button type="button" onClick={accept} className={primary} style={primaryStyle}>
						Accetta e continua
					</button>
				}
			>
				Le tue domande, il nome e le coordinate della località visualizzata vengono inviati ad Anthropic, che gestisce Claude, per preparare la risposta. Non scrivere dati personali. Le risposte possono contenere errori.
			</Gate>
		);
	}

	return <Conversation chat={chat} place={place} />;
}

function Conversation({ chat, place }: WeatherChatProps) {
	const { turns, isAnswering, error, canRetry, remaining } = chat;
	const [draft, setDraft] = useState('');
	const lastRef = useRef<HTMLDivElement>(null);

	const question = draft.trim();
	const tooLong = question.length > MAX_QUESTION_CHARS;
	const canSend = !isAnswering && question !== '' && !tooLong;

	useEffect(() => {
		// All'inizio dell'ultimo elemento: è da lì che si comincia a leggere.
		if (turns.length > 0) lastRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
	}, [turns.length, isAnswering, error]);

	const submit = () => {
		if (!canSend) return;
		setDraft('');
		chat.send(question, place);
	};

	const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
		// Durante la composizione di un accento Invio conferma la lettera.
		if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
		e.preventDefault();
		submit();
	};

	return (
		<div className="flex flex-col gap-4">
			{turns.length === 0 ? (
				<div className="flex flex-col gap-2.5">
					<p className="m-0 mb-1 text-[15px] leading-snug" style={muted}>
						Il tempo di oggi e dei prossimi giorni, o di qualunque giorno dal 1940.
					</p>
					{chatSuggestions(place.name).map((text) => (
						<button
							key={text}
							type="button"
							disabled={isAnswering}
							onClick={() => chat.send(text, place)}
							className="tile dt-secondary min-h-11 px-4 py-2.5 text-left text-[15px]"
							style={{ color: 'var(--color-duet-ink)' }}
						>
							{text}
						</button>
					))}
				</div>
			) : (
				<button
					type="button"
					onClick={chat.reset}
					disabled={isAnswering}
					className="dt-secondary min-h-11 self-end rounded-xl px-3 text-sm font-medium disabled:opacity-40"
					style={{ color: 'var(--color-duet-accent-ink)' }}
				>
					Nuova conversazione
				</button>
			)}

			<div role="log" aria-label="Conversazione" className="flex flex-col gap-3">
				{turns.map((turn, i) => {
					const mine = turn.role === 'user';
					return (
						<div
							key={i}
							ref={i === turns.length - 1 ? lastRef : undefined}
							className={`max-w-[88%] scroll-mt-4 whitespace-pre-line break-words rounded-[18px] px-3.5 py-2.5 text-[15px] leading-relaxed ${mine ? 'self-end' : 'self-start'}`}
							style={{ background: mine ? 'var(--color-duet-accent-soft)' : 'var(--color-duet-surface-2)' }}
						>
							<span className="sr-only">{mine ? 'Tu: ' : 'Claude: '}</span>
							{turn.text}
						</div>
					);
				})}
				{isAnswering && (
					<p className="m-0 text-sm" style={muted}>Sto cercando nei dati…</p>
				)}
			</div>

			{error && (
				<div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-sm" style={{ background: 'var(--color-duet-red-bg)', color: 'var(--color-duet-red-ink)' }}>
					<span className="min-w-0 flex-1">{error}</span>
					{canRetry && (
						<button
							type="button"
							onClick={() => chat.retry(place)}
							className="dt-secondary min-h-11 rounded-xl px-4 font-semibold"
							style={{ background: 'var(--color-duet-surface)', color: 'var(--color-duet-ink)' }}
						>
							Riprova
						</button>
					)}
				</div>
			)}

			<form
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
				className="sticky bottom-0 flex flex-col gap-1.5 pb-1 pt-2"
				style={{ background: 'var(--color-duet-surface)' }}
			>
				<div className="flex items-end gap-2.5">
					<textarea
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						onKeyDown={onKeyDown}
						rows={2}
						aria-label="La tua domanda"
						aria-invalid={tooLong}
						placeholder="Fai una domanda"
						className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl px-3.5 py-2.5 text-base outline-none focus:shadow-[0_0_0_2px_var(--color-duet-accent)]"
						style={{ background: 'var(--color-duet-surface-2)', color: 'var(--color-duet-ink)' }}
					/>
					<button
						type="submit"
						disabled={!canSend}
						aria-label="Invia"
						className="dt-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
						style={primaryStyle}
					>
						<ArrowUp className="h-5 w-5" aria-hidden="true" />
					</button>
				</div>
				<p className="m-0 text-xs" style={tooLong ? { color: 'var(--color-duet-red-ink)' } : muted}>
					{tooLong
						? `${question.length} caratteri su ${MAX_QUESTION_CHARS}`
						: remaining !== null && remaining <= FEW_QUESTIONS
							? remaining === 0
								? 'Hai usato tutte le domande di oggi.'
								: `Domande rimaste oggi: ${remaining}`
							: 'Claude può sbagliare: per le allerte vale il bollettino ufficiale.'}
				</p>
			</form>
		</div>
	);
}

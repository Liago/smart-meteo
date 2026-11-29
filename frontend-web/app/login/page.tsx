'use client';

import { createClient } from '@/lib/supabase/client';
import { useMemo, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import BrandMark from '@/components/shell/BrandMark';

type Mode = 'signin' | 'signup';

const COPY: Record<Mode, { title: string; lead: string; cta: string; hint: string; autocomplete: string }> = {
	signin: {
		title: 'Bentornato',
		lead: 'Accedi per ritrovare i tuoi luoghi su ogni dispositivo.',
		cta: 'Accedi',
		hint: 'La password che hai scelto alla registrazione.',
		autocomplete: 'current-password',
	},
	signup: {
		title: 'Crea un account',
		lead: 'Ti mandiamo un’email per confermare l’indirizzo.',
		cta: 'Registrati',
		hint: 'Almeno 6 caratteri.',
		autocomplete: 'new-password',
	},
};

/**
 * I due messaggi di Supabase che un utente incontra davvero, in italiano. Gli
 * altri si mostrano così come arrivano: appiattirli in un generico «qualcosa
 * è andato storto» toglierebbe l'unica informazione utile.
 */
function translateError(message: string): string {
	if (/invalid login credentials/i.test(message)) return 'Email o password non corrette.';
	if (/email not confirmed/i.test(message)) return 'Email non ancora confermata: controlla la posta.';
	return message;
}

function LoginForm() {
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [mode, setMode] = useState<Mode>('signin');
	const [message, setMessage] = useState<string | null>(null);

	const router = useRouter();
	const searchParams = useSearchParams();
	const redirectTo = searchParams.get('redirect') || '/';
	const supabase = useMemo(() => createClient(), []);
	const copy = COPY[mode];

	// Il pulsante resta spento finché i campi sono vuoti: un clic che non fa
	// nulla si legge come un guasto di rete.
	const disabled = loading || email.trim() === '' || password === '';

	const handleAuth = async (e: React.FormEvent) => {
		e.preventDefault();
		if (disabled) return;
		setLoading(true);
		setError(null);
		setMessage(null);

		// Uno spazio incollato dal gestore di password fa rispondere a Supabase
		// «credenziali non valide» con la password giusta: il più ingannevole
		// degli errori.
		const cleanEmail = email.trim();

		try {
			if (mode === 'signup') {
				const { error } = await supabase.auth.signUp({
					email: cleanEmail,
					password,
					options: { emailRedirectTo: `${location.origin}/auth/callback` },
				});
				if (error) throw error;
				setMessage('Controlla la tua email per confermare la registrazione.');
			} else {
				const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
				if (error) throw error;
				router.push(redirectTo);
				router.refresh();
			}
		} catch (err: unknown) {
			setError(translateError(err instanceof Error ? err.message : 'Si è verificato un errore'));
		} finally {
			setLoading(false);
		}
	};

	const switchMode = (next: Mode) => {
		setMode(next);
		setError(null);
		setMessage(null);
	};

	const field = 'dt-input h-12 w-full rounded-xl px-3.5 text-base outline-none';
	const fieldStyle = { background: 'var(--color-duet-surface)', border: '1px solid var(--color-duet-border-strong)', color: 'var(--color-duet-ink)' };

	return (
		<div className="flex w-full max-w-[420px] flex-col items-center gap-6">
			<Link href="/" className="flex items-center gap-2.5 no-underline" style={{ color: 'var(--color-duet-ink)' }}>
				<BrandMark size={40} />
				<span className="text-xl font-bold tracking-tight">Smart Meteo</span>
			</Link>

			<form onSubmit={handleAuth} className="glass flex w-full flex-col gap-[18px] p-7" noValidate>
				<div className="flex flex-col gap-1.5">
					<h1 className="m-0 text-[26px] font-bold tracking-tight">{copy.title}</h1>
					<p className="m-0 text-[15px] leading-snug" style={{ color: 'var(--color-duet-muted)' }}>{copy.lead}</p>
				</div>

				<div role="group" aria-label="Accesso o registrazione" className="grid grid-cols-2 gap-0.5 rounded-xl p-[3px]" style={{ background: 'var(--color-duet-surface-2)' }}>
					{(['signin', 'signup'] as Mode[]).map((m) => {
						const active = m === mode;
						return (
							<button
								key={m}
								type="button"
								aria-pressed={active}
								onClick={() => switchMode(m)}
								className="min-h-[38px] rounded-[9px] text-sm"
								style={{
									fontWeight: active ? 600 : 500,
									color: 'var(--color-duet-ink)',
									background: active ? 'var(--color-duet-surface)' : 'transparent',
									boxShadow: active ? 'var(--shadow-card)' : 'none',
								}}
							>
								{m === 'signin' ? 'Ho un account' : 'Sono nuovo'}
							</button>
						);
					})}
				</div>

				<div className="flex flex-col gap-1.5">
					<label htmlFor="email" className="text-sm font-semibold">Email</label>
					<input
						id="email"
						type="email"
						autoComplete="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						required
						className={field}
						style={fieldStyle}
						placeholder="nome@esempio.it"
					/>
				</div>

				<div className="flex flex-col gap-1.5">
					<label htmlFor="password" className="text-sm font-semibold">Password</label>
					<input
						id="password"
						type="password"
						autoComplete={copy.autocomplete}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						required
						minLength={6}
						aria-describedby="password-hint"
						className={field}
						style={fieldStyle}
					/>
					<span id="password-hint" className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>{copy.hint}</span>
				</div>

				{error && (
					<p role="alert" className="m-0 rounded-xl px-3.5 py-3 text-sm" style={{ background: 'var(--color-duet-red-bg)', color: 'var(--color-duet-red-ink)' }}>
						{error}
					</p>
				)}

				{message && (
					<p role="status" className="m-0 rounded-xl px-3.5 py-3 text-sm" style={{ background: 'var(--color-duet-green-bg)', color: 'var(--color-duet-green-ink)' }}>
						{message}
					</p>
				)}

				<button
					type="submit"
					disabled={disabled}
					className="dt-primary h-[50px] rounded-[14px] text-base font-semibold disabled:cursor-not-allowed"
					style={{
						background: disabled ? 'var(--color-duet-surface-2)' : 'var(--color-duet-accent)',
						color: disabled ? 'var(--color-duet-muted)' : 'var(--color-duet-surface)',
					}}
				>
					{loading ? 'Un momento…' : copy.cta}
				</button>

				<p className="m-0 text-[13px] leading-snug" style={{ color: 'var(--color-duet-muted)' }}>
					Con l&apos;account i tuoi luoghi e le fonti scelte arrivano anche sull&apos;app iOS.
				</p>
			</form>

			<Link href="/" className="inline-flex min-h-11 items-center text-[15px] font-medium no-underline">
				Continua senza accedere
			</Link>
		</div>
	);
}

export default function LoginPage() {
	return (
		<div className="flex min-h-screen items-center justify-center px-4 py-12" style={{ background: 'var(--color-duet-bg)' }}>
			<Suspense fallback={<div className="glass p-8">Caricamento…</div>}>
				<LoginForm />
			</Suspense>
		</div>
	);
}

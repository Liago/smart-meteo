'use client';

import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, UserRound } from 'lucide-react';
import type { User } from '@supabase/supabase-js';

interface AuthButtonProps {
	/**
	 * `sidebar`: voce piena della barra laterale, con l'email sotto.
	 * `compact`: pulsante tondo dell'intestazione su telefono.
	 */
	variant?: 'sidebar' | 'compact';
}

export default function AuthButton({ variant = 'sidebar' }: AuthButtonProps) {
	const [user, setUser] = useState<User | null>(null);
	const [loading, setLoading] = useState(true);
	const router = useRouter();
	// Un client solo per istanza: ricrearlo a ogni render rifarebbe partire
	// l'effetto e la sottoscrizione all'infinito.
	const supabase = useMemo(() => createClient(), []);

	useEffect(() => {
		let active = true;
		supabase.auth.getUser().then(({ data: { user } }) => {
			if (!active) return;
			setUser(user ?? null);
			setLoading(false);
		});

		const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
			setUser(session?.user ?? null);
		});

		return () => {
			active = false;
			subscription.unsubscribe();
		};
	}, [supabase]);

	const handleSignOut = async () => {
		await supabase.auth.signOut();
		router.refresh();
	};

	if (variant === 'compact') {
		if (loading) {
			return <span className="skeleton block h-11 w-11 rounded-full" aria-hidden="true" />;
		}
		if (user) {
			return (
				<button
					type="button"
					onClick={handleSignOut}
					aria-label={`Esci (${user.email ?? 'account'})`}
					title={user.email ?? undefined}
					className="dt-icon-btn flex h-11 w-11 items-center justify-center rounded-full"
					style={{ background: 'var(--color-duet-surface)', boxShadow: 'var(--shadow-card)', color: 'var(--color-duet-ink)' }}
				>
					<LogOut className="h-[19px] w-[19px]" aria-hidden="true" />
				</button>
			);
		}
		return (
			<Link
				href="/login"
				className="dt-primary inline-flex h-11 items-center rounded-full px-4 text-[14px] font-semibold"
				style={{ background: 'var(--color-duet-accent)', color: 'var(--color-duet-surface)' }}
			>
				Accedi
			</Link>
		);
	}

	if (loading) {
		return <span className="skeleton mx-3 block h-11 rounded-xl" aria-hidden="true" />;
	}

	if (user) {
		return (
			<div className="flex items-center gap-3 rounded-xl px-3 py-2">
				<span
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
					style={{ background: 'var(--color-duet-accent-soft)', color: 'var(--color-duet-accent-ink)' }}
					aria-hidden="true"
				>
					<UserRound className="h-[18px] w-[18px]" />
				</span>
				<span className="min-w-0 flex-1 truncate text-[13px]" style={{ color: 'var(--color-duet-muted)' }} title={user.email ?? undefined}>
					{user.email}
				</span>
				<button
					type="button"
					onClick={handleSignOut}
					className="dt-icon-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
					style={{ color: 'var(--color-duet-muted)' }}
					aria-label="Esci"
					title="Esci"
				>
					<LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
				</button>
			</div>
		);
	}

	return (
		<Link
			href="/login"
			className="nav-item flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium no-underline"
			style={{ color: 'var(--color-duet-ink)' }}
		>
			<UserRound className="h-5 w-5" aria-hidden="true" />
			Accedi
		</Link>
	);
}

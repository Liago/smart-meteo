'use client';

import { AlertTriangle, Check, CircleHelp } from 'lucide-react';
import type { ConfidenceIndex } from '@/lib/types';

interface ReliabilityCardProps {
	confidence?: ConfidenceIndex | null;
	sourcesCount: number;
	/** Apre la sezione «Fonti». */
	onOpen?: () => void;
}

const COPY: Record<ConfidenceIndex['level'], { title: string; tone: string; bg: string }> = {
	high: { title: 'Le fonti concordano', tone: 'var(--color-duet-green-ink)', bg: 'var(--color-duet-green-bg)' },
	medium: { title: 'Accordo parziale', tone: 'var(--color-duet-amber-strong)', bg: 'var(--color-duet-amber-bg)' },
	low: { title: 'Le fonti non concordano', tone: 'var(--color-duet-red-ink)', bg: 'var(--color-duet-red-bg)' },
};

/**
 * Quanto fidarsi della previsione, in una riga.
 *
 * L'indice di accordo stava dentro la sezione Fonti, che è diagnostica: chi
 * guarda il meteo di oggi non ci arrivava mai. Qui ne resta il giudizio e la
 * forbice di temperatura fra la fonte più fredda e la più calda — il modo
 * più concreto di dire «quanto può sbagliare» — e il clic porta al resto.
 */
export default function ReliabilityCard({ confidence, sourcesCount, onOpen }: ReliabilityCardProps) {
	const copy = confidence ? COPY[confidence.level] : null;
	const range = confidence?.temperature ?? null;
	// La forbice sulla scala: da 5° sotto la più fredda a 5° sopra la più calda.
	const span = range ? Math.max(range.max - range.min, 0) : 0;
	const pad = 5;
	const left = range ? (pad / (span + 2 * pad)) * 100 : 0;
	const width = range ? (span / (span + 2 * pad)) * 100 : 0;
	const Icon = !confidence ? CircleHelp : confidence.level === 'high' ? Check : AlertTriangle;

	return (
		<a
			href="#fonti"
			onClick={(e) => {
				if (!onOpen) return;
				e.preventDefault();
				onOpen();
			}}
			className="glass dt-card-link flex flex-col gap-3.5 p-5 no-underline"
			style={{ color: 'var(--color-duet-ink)' }}
		>
			<span className="flex items-center justify-between gap-3">
				<span className="card-label">Affidabilità</span>
				<span className="text-[15px] font-medium" style={{ color: 'var(--color-duet-accent-ink)' }}>Vedi le fonti</span>
			</span>
			<span className="flex items-center gap-3.5">
				<span
					className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
					style={{ background: copy?.bg ?? 'var(--color-duet-surface-2)', color: copy?.tone ?? 'var(--color-duet-muted)' }}
					aria-hidden="true"
				>
					<Icon className="h-[22px] w-[22px]" strokeWidth={2.2} />
				</span>
				<span className="flex flex-col gap-0.5">
					<span className="text-xl font-semibold">{copy?.title ?? `${sourcesCount} fonti`}</span>
					<span className="text-sm" style={{ color: 'var(--color-duet-muted)' }}>
						{confidence
							? `Indice di accordo ${confidence.score} su 100 · ${sourcesCount} fonti`
							: `Previsione aggregata da ${sourcesCount} fonti`}
					</span>
				</span>
			</span>
			{range && (
				<span className="flex flex-col gap-2">
					<span className="relative block h-2 rounded-full" style={{ background: 'var(--color-duet-surface-2)' }} aria-hidden="true">
						<span
							className="absolute inset-y-0 rounded-full"
							style={{ left: `${left}%`, width: `${Math.max(width, 2)}%`, background: 'var(--color-duet-accent)' }}
						/>
					</span>
					<span className="flex justify-between text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>
						<span>Più fredda {Math.round(range.min)}°</span>
						<span>Più calda {Math.round(range.max)}°</span>
					</span>
				</span>
			)}
		</a>
	);
}

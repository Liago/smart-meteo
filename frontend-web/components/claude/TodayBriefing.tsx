'use client';

import { useState } from 'react';
import { ChevronRight, MessageCircle } from 'lucide-react';
import type { Briefing } from '@/lib/types';
import Modal from '../ui/Modal';
import BriefingDetail from './BriefingDetail';

interface TodayBriefingProps {
	/** Assente se è in arrivo o se non è disponibile. */
	briefing?: Briefing;
	isLoading: boolean;
	onAsk: () => void;
}

/**
 * La giornata raccontata da Claude, in «Oggi». Da qui si aprono le 48 ore e
 * le domande.
 *
 * Senza racconto la scheda resta, ridotta alle domande: sono un servizio a
 * parte, con un limite a parte, e non devono sparire con lui.
 */
export default function TodayBriefing({ briefing, isLoading, onAsk }: TodayBriefingProps) {
	const [detailOpen, setDetailOpen] = useState(false);

	const button = 'dt-secondary inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-[15px] font-semibold';
	const askButton = (
		<button
			type="button"
			onClick={onAsk}
			aria-haspopup="dialog"
			className={button}
			style={{ background: 'var(--color-duet-surface-2)', color: 'var(--color-duet-accent-ink)' }}
		>
			<MessageCircle className="h-[18px] w-[18px]" aria-hidden="true" />
			Chiedi a Claude
		</button>
	);

	return (
		<section className="glass flex flex-col gap-3 p-5" aria-label="La giornata raccontata da Claude">
			{briefing ? (
				<>
					<h2 className="card-label m-0">La giornata</h2>
					<p className="m-0 text-xl font-semibold leading-snug">{briefing.title}</p>
					<p className="m-0 max-w-[75ch] text-base leading-relaxed" style={{ color: 'var(--color-duet-ink-soft)' }}>
						{briefing.day}
					</p>
					<div className="mt-1 flex flex-wrap gap-2.5">
						<button
							type="button"
							onClick={() => setDetailOpen(true)}
							aria-haspopup="dialog"
							className={button}
							style={{ background: 'var(--color-duet-accent-soft)', color: 'var(--color-duet-accent-ink)' }}
						>
							Prossime 48 ore
							<ChevronRight className="h-4 w-4" aria-hidden="true" />
						</button>
						{askButton}
					</div>
					<Modal isOpen={detailOpen} onClose={() => setDetailOpen(false)} title="Prossime 48 ore">
						<BriefingDetail briefing={briefing} />
					</Modal>
				</>
			) : isLoading ? (
				<div role="status" aria-label="Racconto della giornata in arrivo" className="flex flex-col gap-3">
					<span className="card-label" aria-hidden="true">La giornata</span>
					<span className="skeleton block h-6 w-1/2 max-w-[260px]" />
					<span className="skeleton block h-4 w-full max-w-[640px]" />
					<span className="skeleton block h-4 w-4/5 max-w-[540px]" />
				</div>
			) : (
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="min-w-0">
						<h2 className="m-0 text-[17px] font-semibold">Domande sul tempo</h2>
						<p className="m-0 mt-0.5 text-sm leading-snug" style={{ color: 'var(--color-duet-muted)' }}>
							Oggi, i prossimi giorni o qualunque giorno dal 1940. Il racconto della giornata ora non è disponibile.
						</p>
					</div>
					{askButton}
				</div>
			)}
		</section>
	);
}

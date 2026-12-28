'use client';

import type { AirQualityDetail } from '@/lib/types';
import { POLLUTANTS, generateAirQualityDescription } from '@/lib/air-quality';

interface AirQualityPanelProps {
	data: AirQualityDetail;
	/** La spiegazione di Claude, quando c'è. */
	explanation?: string | null;
}

/**
 * Contenuto della modale "Qualità dell'aria": la frase di sintesi e la griglia
 * degli inquinanti. Il badge di categoria sta nel titolo della modale, che è
 * dove `Modal` accetta nodi arbitrari.
 */
export default function AirQualityPanel({ data, explanation }: AirQualityPanelProps) {
	return (
		<div>
			<p className="text-sm mb-5" style={{ color: 'var(--color-duet-ink-soft)' }}>{generateAirQualityDescription(data)}</p>

			{explanation && (
				<div className="tile mb-5 flex flex-col gap-1.5 p-4">
					<h3 className="card-label m-0">Che aria si respira</h3>
					<p className="m-0 text-[15px] leading-relaxed">{explanation}</p>
					<p className="m-0 text-xs" style={{ color: 'var(--color-duet-muted)' }}>
						Testo scritto da Claude. Non sostituisce il parere di un medico.
					</p>
				</div>
			)}

			<div className="grid grid-cols-3 gap-2.5">
				{POLLUTANTS.map((p) => {
					const value = data[p.key];
					return (
						<div key={p.key} className="rounded-lg p-3.5 text-center" style={{ background: 'var(--color-duet-bg)', border: '1px solid var(--color-duet-border)' }}>
							<div className="text-[11px] uppercase tracking-wide" style={{ color: 'var(--color-duet-muted)' }}>{p.label}</div>
							<div className="text-lg font-bold mt-0.5" style={{ color: 'var(--color-duet-ink)' }}>
								{value != null ? value.toFixed(1) : '--'}
							</div>
							<div className="text-[10px]" style={{ color: 'var(--color-duet-faint)' }}>µg/m³</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}

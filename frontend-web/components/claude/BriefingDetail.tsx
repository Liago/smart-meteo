'use client';

import type { Briefing, BriefingPeriod } from '@/lib/types';
import { periodNumbers, periodReasons } from '@/lib/claude';

const CONFIDENCE_TONE: Record<BriefingPeriod['confidence'], string> = {
	alta: 'text-tone-green',
	media: 'text-tone-yellow',
	bassa: 'text-tone-orange',
};

const muted = { color: 'var(--color-duet-muted)' };

/** La previsione descrittiva delle prossime 48 ore, con quanto fidarsi. */
export default function BriefingDetail({ briefing }: { briefing: Briefing }) {
	const { reliability, periods, comparison, normal } = briefing;

	return (
		<div className="flex flex-col gap-6">
			<section className="tile flex flex-col gap-1.5 p-4">
				<h3 className="card-label m-0">Quanto fidarsi</h3>
				<p className="m-0 text-[15px] leading-relaxed">{reliability}</p>
			</section>

			<ul className="m-0 flex list-none flex-col p-0">
				{periods.map((period, i) => {
					const reasons = periodReasons(period);
					return (
						<li
							key={period.id}
							className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0"
							style={{ borderTop: i > 0 ? '1px solid var(--color-duet-border)' : undefined }}
						>
							<div className="flex items-baseline justify-between gap-3">
								<h3 className="m-0 text-[17px] font-semibold">{period.label}</h3>
								<span className={`shrink-0 text-[13px] font-semibold ${CONFIDENCE_TONE[period.confidence] ?? ''}`}>
									Fiducia {period.confidence}
								</span>
							</div>
							<p className="m-0 text-sm" style={muted}>{periodNumbers(period)}</p>
							<p className="m-0 mt-0.5 text-[15px] leading-relaxed">{period.text}</p>
							{reasons && <p className="m-0 text-[13px] leading-snug" style={muted}>{reasons}</p>}
						</li>
					);
				})}
			</ul>

			{comparison && (
				<section className="tile flex flex-col gap-1.5 p-4">
					<h3 className="card-label m-0">Rispetto al solito</h3>
					<p className="m-0 text-[15px] leading-relaxed">{comparison}</p>
					{normal && (
						<p className="m-0 text-[13px] leading-snug" style={muted}>
							Media {normal.period} intorno a questa data: {Math.round(normal.temp_min)}° / {Math.round(normal.temp_max)}°, dalla rianalisi ERA5.
						</p>
					)}
				</section>
			)}

			<p className="m-0 text-[13px] leading-relaxed" style={muted}>
				La fiducia scende se gli scenari del modello si allargano, se la pioggia è in bilico, se ci sono temporali o se le fonti non concordano.
				Testi scritti da Claude, un&apos;intelligenza artificiale, a partire dai dati di Smart Meteo. Possono contenere errori: per le allerte vale il bollettino ufficiale.
			</p>
		</div>
	);
}

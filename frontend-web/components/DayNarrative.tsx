'use client';

import { useMemo } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type { AstronomyData, DailyForecast, ForecastCurrent, HourlyForecast } from '@/lib/types';
import { buildDayNarrative } from '@/lib/narrative';
import WeatherIcon from './WeatherIcon';

interface DayNarrativeProps {
	current: ForecastCurrent;
	hourly?: HourlyForecast[];
	daily?: DailyForecast[];
	astronomy?: AstronomyData;
	/** Solo i consigli: la giornata è già raccontata dalla scheda di Claude. */
	adviceOnly?: boolean;
}

/**
 * Racconto discorsivo della giornata, fascia per fascia, con i consigli.
 * Tutta la logica sta in `lib/narrative.ts`: qui si renderizza soltanto. Se i
 * dati non bastano a raccontare nulla il motore restituisce `null` e la
 * scheda sparisce, senza placeholder.
 *
 * Le fasce già trascorse non si mostrano: alle dieci di sera «Mattina:
 * sereno» è cronaca, non previsione. Se fossero tutte passate — succede solo
 * a ridosso di mezzanotte — resta l'ultima.
 *
 * «Domani» non sta più qui: dal revamp è la riga sotto la temperatura, che
 * apre la settimana — la domanda viene subito dopo «che tempo fa adesso».
 */
export default function DayNarrative({ current, hourly, daily, astronomy, adviceOnly = false }: DayNarrativeProps) {
	const narrative = useMemo(
		() => buildDayNarrative({ current, hourly, daily, astronomy }),
		[current, hourly, daily, astronomy]
	);

	if (!narrative) return null;

	const { parts, advice } = narrative;
	if (adviceOnly && advice.length === 0) return null;
	const upcoming = parts.filter((p) => !p.isPast);
	const visible = upcoming.length > 0 ? upcoming : parts.slice(-1);

	return (
		<section className="glass p-5" style={{ color: 'var(--color-duet-ink)' }} aria-label={adviceOnly ? 'Consigli' : 'Racconto della giornata'}>
			<div className="flex flex-wrap gap-x-8 gap-y-5">
				{!adviceOnly && <div className="flex min-w-[260px] flex-[1_1_340px] flex-col gap-3">
					<h2 className="card-label m-0">La giornata</h2>
					<ul className="m-0 flex list-none flex-col gap-3.5 p-0">
						{visible.map((part) => (
							<li key={part.id} className="flex items-start gap-3">
								<span className="icon-chip h-[38px] w-[38px] shrink-0" aria-hidden="true">
									<WeatherIcon code={part.code ?? undefined} className="h-5 w-5" />
								</span>
								<div className="min-w-0">
									<p className="m-0 text-[13px] font-semibold" style={{ color: 'var(--color-duet-muted)' }}>{part.label}</p>
									<p className="m-0 mt-0.5 text-[15px] leading-relaxed">{part.sentence}</p>
								</div>
							</li>
						))}
					</ul>
				</div>}

				{advice.length > 0 && (
					<div className="flex min-w-[240px] flex-[1_1_300px] flex-col gap-3">
						<h2 className="card-label m-0">Consigli</h2>
						<ul className="m-0 flex list-none flex-col gap-2.5 p-0">
							{advice.map((item) => {
								const warning = item.severity === 'warning';
								const Icon = warning ? AlertTriangle : Info;
								return (
									<li key={item.id} className="flex items-start gap-3">
										<Icon
											className="mt-0.5 h-[18px] w-[18px] shrink-0"
											style={{ color: warning ? 'var(--color-duet-orange-ink)' : 'var(--color-duet-accent-ink)' }}
											aria-hidden="true"
										/>
										<p className="m-0 text-[15px] leading-relaxed" style={{ color: warning ? 'var(--color-duet-ink)' : 'var(--color-duet-ink-soft)' }}>
											{item.text}
										</p>
									</li>
								);
							})}
						</ul>
					</div>
				)}
			</div>
		</section>
	);
}

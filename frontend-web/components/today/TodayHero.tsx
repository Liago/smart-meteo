'use client';

import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import type { DailyForecast, ForecastCurrent } from '@/lib/types';
import { getConditionLabel } from '@/lib/weather-utils';
import WeatherIllustration from '../WeatherIllustration';
import WeatherIcon from '../WeatherIcon';

interface TodayHeroProps {
	current: ForecastCurrent;
	/** Il giorno di oggi in `daily`, scelto per data: da qui massima e minima. */
	today?: DailyForecast;
	/** Frase su domani dal motore del racconto; null se non c'è abbastanza per dirla. */
	tomorrow?: string | null;
	tomorrowCode?: string | number | null;
	isDay?: boolean;
	/** Apre la sezione «Settimana». */
	onOpenWeek?: () => void;
}

const deg = (v: number | null | undefined) => (v == null ? '--' : `${Math.round(v)}°`);

/**
 * Il blocco a colpo d'occhio: temperatura, condizione, massima e minima.
 *
 * Sta sul fondo pagina e non dentro una scheda, come il titolo grande di iOS:
 * è l'unica cosa della pagina che non ha bisogno di una cornice per farsi
 * leggere. Sotto, una sola riga su domani — la domanda che viene subito dopo
 * «che tempo fa» — che apre la settimana.
 */
export default function TodayHero({ current, today, tomorrow, tomorrowCode, isDay, onOpenWeek }: TodayHeroProps) {
	const hour = new Date().getHours();
	const day = isDay ?? (hour >= 7 && hour < 19);
	const parts = [
		today?.temp_max != null ? `Max ${deg(today.temp_max)}` : null,
		today?.temp_min != null ? `Min ${deg(today.temp_min)}` : null,
		current.feels_like != null ? `Percepita ${deg(current.feels_like)}` : null,
	].filter(Boolean);

	return (
		<section aria-label="Condizioni attuali" className="flex flex-col gap-2 py-1">
			<motion.div
				key={current.temperature}
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ duration: 0.4 }}
				className="flex items-center gap-4 sm:gap-5"
			>
				<span
					className="text-[104px] font-extralight leading-[0.95] tracking-[-0.05em] sm:text-[136px]"
					aria-label={`${current.temperature != null ? Math.round(current.temperature) : '--'} gradi`}
				>
					{deg(current.temperature)}
				</span>
				<WeatherIllustration condition={current.condition} isDay={day} className="h-24 w-24 shrink-0 sm:h-[120px] sm:w-[120px]" />
			</motion.div>

			<p className="m-0 text-[22px] font-semibold tracking-tight sm:text-[26px]">{getConditionLabel(current.condition)}</p>
			{parts.length > 0 && (
				<p className="m-0 text-base" style={{ color: 'var(--color-duet-muted)' }}>{parts.join(' · ')}</p>
			)}

			{tomorrow && (
				<a
					href="#settimana"
					onClick={(e) => {
						if (!onOpenWeek) return;
						e.preventDefault();
						onOpenWeek();
					}}
					className="dt-card-link mt-3 inline-flex min-h-11 max-w-full items-center gap-2.5 self-start rounded-full py-2 pl-2.5 pr-3.5 text-[15px] no-underline"
					style={{ background: 'var(--color-duet-surface)', boxShadow: 'var(--shadow-card)', color: 'var(--color-duet-ink)' }}
				>
					<WeatherIcon code={tomorrowCode ?? undefined} className="h-6 w-6 shrink-0" style={{ color: 'var(--color-duet-accent-ink)' }} />
					<span className="min-w-0">
						<strong className="font-semibold">Domani</strong>{' '}
						<span style={{ color: 'var(--color-duet-ink-soft)' }}>{tomorrow}</span>
					</span>
					<ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--color-duet-muted)' }} aria-hidden="true" />
				</a>
			)}
		</section>
	);
}

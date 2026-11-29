'use client';

import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { AstronomyData, DailyForecast, HourlyForecast } from '@/lib/types';
import { weekDays } from '@/lib/dashboard';
import { MS_TO_KMH, getUvLabel, getWMOWeatherInfo } from '@/lib/weather-utils';
import WeatherIcon from './WeatherIcon';

interface WeekViewProps {
	daily?: DailyForecast[];
	hourly?: HourlyForecast[];
	astronomy?: AstronomyData;
	/** Apre il dettaglio orario sul giorno (YYYY-MM-DD). */
	onOpenDetail?: (date: string) => void;
	/** Orologio iniettabile per i test. */
	now?: Date;
}

/** Le ore mostrate nella striscia del giorno: ogni tre, da mezzanotte. */
const SLOT_HOURS = [0, 3, 6, 9, 12, 15, 18, 21];

/** «lun», «mar»… dal giorno locale, senza passare per il fuso del browser. */
function parseDate(date: string): Date {
	const [y, m, d] = date.slice(0, 10).split('-').map(Number);
	return new Date(y!, m! - 1, d!);
}

export function dayName(date: string, today: string): string {
	if (date.slice(0, 10) === today) return 'Oggi';
	const name = parseDate(date).toLocaleDateString('it-IT', { weekday: 'short' });
	return name.charAt(0).toUpperCase() + name.slice(1);
}

function shortDate(date: string): string {
	return parseDate(date).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

function longDate(date: string, today: string): string {
	const label = parseDate(date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
	const capital = label.charAt(0).toUpperCase() + label.slice(1);
	return date.slice(0, 10) === today ? `Oggi, ${label}` : capital;
}

const deg = (v: number | null | undefined) => (v == null ? '--' : `${Math.round(v)}°`);
const mmText = (v: number) => `${v.toLocaleString('it-IT', { maximumFractionDigits: 1 })} mm`;

/**
 * La settimana: l'elenco dei giorni e, accanto, il giorno scelto.
 *
 * Il tema «Notte» apriva ogni giorno a fisarmonica dentro l'elenco, e due
 * giorni aperti spingevano il terzo fuori dallo schermo. Ora la lista resta
 * ferma — è lo strumento per confrontare — e il dettaglio cambia al suo
 * fianco; su telefono scende sotto la lista.
 *
 * Le barre usano **la scala della settimana**, non una fissa da -5 a 40°: a
 * novembre la scala fissa stringeva sette giorni in un quarto della barra, e
 * confrontare i giorni è l'unica domanda a cui questa schermata risponde. Oggi
 * è la prima riga, come su iOS; ieri non compare mai, e si sceglie per data,
 * non per posizione — `daily` può aprirsi con il giorno prima.
 */
export default function WeekView({ daily, hourly, astronomy, onOpenDetail, now }: WeekViewProps) {
	const today = (now ?? new Date()).toLocaleDateString('sv-SE');
	const days = useMemo(() => weekDays(daily, now), [daily, now]);
	const [picked, setPicked] = useState<string | null>(null);

	if (days.length === 0) return null;

	const selected = days.find((d) => d.date === picked) ?? days[0]!;
	const date = selected.date.slice(0, 10);

	const mins = days.map((d) => d.temp_min).filter((v): v is number => v != null);
	const maxs = days.map((d) => d.temp_max).filter((v): v is number => v != null);
	const all = [...mins, ...maxs];
	const lo = all.length ? Math.min(...all) : 0;
	const hi = all.length ? Math.max(...all) : 1;
	const span = Math.max(hi - lo, 1);

	const dayHours = (hourly ?? []).filter((h) => h.time.startsWith(date));
	const slots = SLOT_HOURS.map((hour) => dayHours.find((h) => Number(h.time.slice(11, 13)) === hour)).filter(
		(h): h is HourlyForecast => h != null
	);
	const sunrise = astronomy?.sunrise ? new Date(astronomy.sunrise).getHours() : 7;
	const sunset = astronomy?.sunset ? new Date(astronomy.sunset).getHours() : 18;

	const windMax = Math.max(...dayHours.map((h) => h.wind_speed ?? -1));
	const gustMax = Math.max(...dayHours.map((h) => h.wind_gust ?? -1));
	const uvMax = selected.uv_index_max ?? (dayHours.length ? Math.max(...dayHours.map((h) => h.uv_index ?? -1)) : -1);

	const stats: { label: string; value: string }[] = [];
	if (selected.precipitation_mm != null) stats.push({ label: 'Pioggia', value: mmText(selected.precipitation_mm) });
	if (selected.precipitation_prob != null) stats.push({ label: 'Probabilità', value: `${Math.round(selected.precipitation_prob)}%` });
	if (selected.snowfall_cm != null && selected.snowfall_cm > 0)
		stats.push({ label: 'Neve fresca', value: `${selected.snowfall_cm.toLocaleString('it-IT', { maximumFractionDigits: 1 })} cm` });
	if (windMax >= 0)
		stats.push({
			label: 'Vento',
			value: `${Math.round(windMax * MS_TO_KMH)} km/h${gustMax >= 0 ? `, raffiche ${Math.round(gustMax * MS_TO_KMH)}` : ''}`,
		});
	if (uvMax >= 0) stats.push({ label: 'Indice UV', value: `${Math.round(uvMax)} · ${getUvLabel(uvMax).toLowerCase()}` });
	if (date === today && astronomy?.sunrise && astronomy?.sunset) {
		const t = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
		stats.push({ label: 'Sole', value: `${t(astronomy.sunrise)} – ${t(astronomy.sunset)}` });
	}

	return (
		<div className="flex flex-wrap items-start gap-5">
			<section aria-label="Prossimi giorni" className="glass min-w-0 flex-[1_1_420px] p-2">
				<ul className="m-0 flex list-none flex-col gap-0.5 p-0">
					{days.map((d) => {
						const active = d.date === selected.date;
						const left = d.temp_min != null ? ((d.temp_min - lo) / span) * 100 : 0;
						const width = d.temp_min != null && d.temp_max != null ? ((d.temp_max - d.temp_min) / span) * 100 : 0;
						const label = getWMOWeatherInfo(d.condition_code).label;
						const name = dayName(d.date, today);
						return (
							<li key={d.date}>
								<button
									type="button"
									aria-pressed={active}
									onClick={() => setPicked(d.date)}
									aria-label={`${name} ${shortDate(d.date)}: ${label}, minima ${deg(d.temp_min)}, massima ${deg(d.temp_max)}`}
									className="dt-row flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left sm:gap-3.5"
									style={{ background: active ? 'var(--color-duet-accent-soft)' : undefined, color: 'var(--color-duet-ink)' }}
								>
									<span className="flex w-[62px] shrink-0 flex-col">
										<span className="text-base font-semibold">{name}</span>
										<span className="text-xs" style={{ color: 'var(--color-duet-muted)' }}>{shortDate(d.date)}</span>
									</span>
									<WeatherIcon code={d.condition_code} className="h-7 w-7 shrink-0" style={{ color: 'var(--color-duet-accent-ink)' }} />
									<span className="w-10 shrink-0 text-[13px] font-semibold" style={{ color: 'var(--color-duet-accent-ink)' }}>
										{d.precipitation_prob != null && d.precipitation_prob >= 20 ? `${Math.round(d.precipitation_prob)}%` : ''}
									</span>
									<span className="w-9 shrink-0 text-right text-base font-medium" style={{ color: 'var(--color-duet-muted)' }}>{deg(d.temp_min)}</span>
									<span className="relative h-1.5 min-w-[60px] flex-1 rounded-full" style={{ background: 'var(--color-duet-surface-2)' }} aria-hidden="true">
										<span
											className="absolute inset-y-0 rounded-full"
											style={{ left: `${left}%`, width: `${Math.max(width, 3)}%`, background: 'linear-gradient(90deg, #4FB3F6, #F5A623)' }}
										/>
									</span>
									<span className="w-9 shrink-0 text-base font-semibold">{deg(d.temp_max)}</span>
								</button>
							</li>
						);
					})}
				</ul>
			</section>

			<section aria-live="polite" aria-labelledby="h-giorno" className="glass flex min-w-0 flex-[1_1_360px] flex-col gap-5 p-5 sm:p-6">
				<div className="flex items-center justify-between gap-4">
					<div className="flex flex-col gap-1">
						<h2 id="h-giorno" className="m-0 text-[22px] font-bold tracking-tight">{longDate(selected.date, today)}</h2>
						<span className="text-base font-medium">{getWMOWeatherInfo(selected.condition_code).label}</span>
						<span className="text-[15px]" style={{ color: 'var(--color-duet-muted)' }}>
							Max {deg(selected.temp_max)} · Min {deg(selected.temp_min)}
						</span>
					</div>
					<WeatherIcon code={selected.condition_code} className="h-16 w-16 shrink-0" style={{ color: 'var(--color-duet-accent-ink)' }} />
				</div>

				{slots.length > 0 && (
					<div className="tile grid gap-1 px-1.5 py-3" style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}>
						{slots.map((h) => {
							const hour = Number(h.time.slice(11, 13));
							return (
								<div key={h.time} className="flex flex-col items-center gap-1.5">
									<span className="text-xs font-medium" style={{ color: 'var(--color-duet-muted)' }}>{h.time.slice(11, 13)}</span>
									<WeatherIcon code={h.condition_code} isNight={hour < sunrise || hour > sunset} className="h-6 w-6" style={{ color: 'var(--color-duet-ink-soft)' }} />
									<span className="text-[15px] font-semibold">{deg(h.temp)}</span>
								</div>
							);
						})}
					</div>
				)}

				{stats.length > 0 && (
					<dl className="m-0 grid gap-x-5 gap-y-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
						{stats.map((s) => (
							<div key={s.label} className="flex flex-col gap-0.5">
								<dt className="card-label text-[12px]">{s.label}</dt>
								<dd className="m-0 text-lg font-semibold">{s.value}</dd>
							</div>
						))}
					</dl>
				)}

				{onOpenDetail && (hourly?.length ?? 0) > 0 && (
					<button
						type="button"
						onClick={() => onOpenDetail(date)}
						className="dt-secondary inline-flex min-h-11 items-center gap-2 self-start rounded-xl px-4 text-[15px] font-semibold"
						style={{ background: 'var(--color-duet-accent-soft)', color: 'var(--color-duet-accent-ink)' }}
					>
						Ora per ora
						<ChevronRight className="h-4 w-4" aria-hidden="true" />
					</button>
				)}
			</section>
		</div>
	);
}

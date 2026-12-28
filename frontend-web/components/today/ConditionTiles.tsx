'use client';

import { useState, type ReactNode } from 'react';
import { CloudRain, Droplets, Gauge, Sun, Wind, Leaf, ChevronRight } from 'lucide-react';
import type { DailyForecast, ForecastCurrent } from '@/lib/types';
import type { MetricId } from '@/lib/metrics';
import { MS_TO_KMH, getUvLabel } from '@/lib/weather-utils';
import { getAqiScale } from '@/lib/air-quality';
import AirQualityPanel from '../AirQualityPanel';
import Modal from '../ui/Modal';

interface ConditionTilesProps {
	current: ForecastCurrent;
	/** Il giorno di oggi in `daily`: millimetri totali e UV massimo. */
	today?: DailyForecast;
	/** Apre il dettaglio orario su una metrica. */
	onOpenMetric?: (metric: MetricId) => void;
	/** La spiegazione dell'aria scritta da Claude. */
	airExplanation?: string | null;
}

/** Le direzioni brevi del backend (N, NE, SO…) per esteso, come si dicono. */
const DIRECTIONS: Record<string, string> = {
	N: 'nord', NE: 'nord-est', E: 'est', SE: 'sud-est', S: 'sud', SO: 'sud-ovest', SW: 'sud-ovest',
	O: 'ovest', W: 'ovest', NO: 'nord-ovest', NW: 'nord-ovest',
};

/**
 * Giudizio sulla pressione: il numero da solo dice poco a chi non è un
 * velista. Le soglie sono larghe di proposito — è un indizio, non una
 * previsione, e la previsione vera è il resto della pagina.
 */
export function pressureNote(hpa: number): string {
	if (hpa < 1000) return 'Bassa: tempo instabile';
	if (hpa > 1022) return 'Alta: tempo stabile';
	return 'Nella norma';
}

/** Posizione su una scala, in percentuale, sempre dentro i bordi. */
const clampPct = (ratio: number) => Math.max(2, Math.min(98, ratio * 100));

interface TileProps {
	icon: ReactNode;
	label: string;
	value: string;
	unit?: string;
	unitClassName?: string;
	note: ReactNode;
	/** Posizione del pallino sulla scala colorata (UV, aria), 0-100. */
	scale?: number;
	onClick?: () => void;
	ariaLabel: string;
}

/**
 * Un riquadro: etichetta, numero grande, una riga che lo spiega.
 *
 * Sostituisce le tessere girevoli del tema «Notte»: il retro di una tessera
 * è un dato che nessuno scopre, e la qualità dell'aria — l'unico con un
 * dettaglio vero — stava proprio lì, dietro le precipitazioni. Ora ogni
 * grandezza ha il suo riquadro, e il clic porta dove si approfondisce.
 */
function Tile({ icon, label, value, unit, unitClassName, note, scale, onClick, ariaLabel }: TileProps) {
	const body = (
		<>
			<span className="card-label flex items-center gap-1.5">
				{icon}
				{label}
			</span>
			<span className="flex items-baseline gap-1.5">
				<span className="text-[30px] font-semibold leading-tight tracking-tight">{value}</span>
				{unit && (
					<span className={`text-base font-medium ${unitClassName ?? ''}`} style={unitClassName ? undefined : { color: 'var(--color-duet-muted)' }}>
						{unit}
					</span>
				)}
			</span>
			{scale != null && (
				<span
					className="relative mt-1 block h-[5px] rounded-full"
					style={{ background: 'linear-gradient(90deg, #34C759, #FFCC00, #FF9500, #FF3B30, #AF52DE)' }}
					aria-hidden="true"
				>
					<span
						className="absolute top-[-4px] h-[13px] w-[13px] -translate-x-1/2 rounded-full"
						style={{ left: `${scale}%`, background: 'var(--color-duet-ink)', boxShadow: '0 0 0 2.5px var(--color-duet-surface)' }}
					/>
				</span>
			)}
			<span className="mt-auto flex items-center gap-1 text-sm leading-snug" style={{ color: 'var(--color-duet-muted)' }}>
				{note}
			</span>
		</>
	);

	const className = 'glass flex min-h-[148px] flex-col gap-1.5 p-4 text-left';
	if (!onClick) {
		return (
			<div className={className} role="group" aria-label={ariaLabel}>
				{body}
			</div>
		);
	}
	return (
		<button type="button" onClick={onClick} aria-label={ariaLabel} className={`${className} dt-card-link w-full cursor-pointer`} style={{ color: 'var(--color-duet-ink)' }}>
			{body}
		</button>
	);
}

const ICON = 'h-[15px] w-[15px]';

export default function ConditionTiles({ current, today, onOpenMetric, airExplanation }: ConditionTilesProps) {
	const [airOpen, setAirOpen] = useState(false);
	const open = (metric: MetricId) => (onOpenMetric ? () => onOpenMetric(metric) : undefined);

	const windKmh = current.wind_speed != null ? Math.round(current.wind_speed * MS_TO_KMH) : null;
	const gustKmh = current.wind_gust != null ? Math.round(current.wind_gust * MS_TO_KMH) : null;
	const direction = current.wind_direction_label ? DIRECTIONS[current.wind_direction_label] ?? current.wind_direction_label : null;
	const windNote = [gustKmh != null ? `Raffiche fino a ${gustKmh}` : null, direction ? `da ${direction}` : null]
		.filter(Boolean)
		.join(' · ');

	const mm = today?.precipitation_mm ?? null;
	const rainProb = today?.precipitation_prob ?? current.precipitation_prob;

	// La tile mostra `aqi` (media pesata fra le sorgenti), il badge della modale
	// l'indice EPA verbatim di WeatherAPI: possono differire di poco. Stessa
	// scelta dell'app iOS.
	const tileAqi = getAqiScale(current.aqi);
	const detailAqi = getAqiScale(current.air_quality?.aqi_us_epa);

	const uvMax = today?.uv_index_max ?? null;

	return (
		<>
			<div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
				<Tile
					icon={<Wind className={ICON} aria-hidden="true" />}
					label="Vento"
					value={windKmh != null ? String(windKmh) : '--'}
					unit="km/h"
					note={windNote || 'Direzione non disponibile'}
					onClick={open('wind')}
					ariaLabel={`Vento ${windKmh ?? 'non disponibile'} chilometri orari${gustKmh != null ? `, raffiche fino a ${gustKmh}` : ''}`}
				/>
				<Tile
					icon={<CloudRain className={ICON} aria-hidden="true" />}
					label={mm != null ? 'Pioggia oggi' : 'Pioggia'}
					value={mm != null ? mm.toLocaleString('it-IT', { maximumFractionDigits: 1 }) : `${Math.round(rainProb ?? 0)}`}
					unit={mm != null ? 'mm' : '%'}
					note={
						mm != null && mm > 0
							? `Probabilità fino al ${Math.round(rainProb ?? 0)}%`
							: (rainProb ?? 0) >= 20
								? `Probabilità ${Math.round(rainProb ?? 0)}%`
								: 'Nessuna pioggia prevista'
					}
					onClick={open('precipitation')}
					ariaLabel={mm != null ? `Pioggia oggi ${mm} millimetri` : `Probabilità di pioggia ${Math.round(rainProb ?? 0)} per cento`}
				/>
				<Tile
					icon={<Droplets className={ICON} aria-hidden="true" />}
					label="Umidità"
					value={current.humidity != null ? String(Math.round(current.humidity)) : '--'}
					unit="%"
					note={current.dew_point != null ? `Punto di rugiada ${Math.round(current.dew_point)}°` : 'Punto di rugiada non disponibile'}
					onClick={open('humidity')}
					ariaLabel={`Umidità ${current.humidity != null ? Math.round(current.humidity) : 'non disponibile'} per cento`}
				/>
				<Tile
					icon={<Sun className={ICON} aria-hidden="true" />}
					label="Indice UV"
					value={current.uv_index != null ? String(Math.round(current.uv_index)) : '--'}
					unit={current.uv_index != null ? getUvLabel(current.uv_index) : undefined}
					scale={current.uv_index != null ? clampPct(current.uv_index / 11) : undefined}
					note={uvMax != null ? `Massimo di oggi ${Math.round(uvMax)}` : 'Proteggiti sopra 3'}
					onClick={open('uv')}
					ariaLabel={`Indice UV ${current.uv_index != null ? Math.round(current.uv_index) : 'non disponibile'}`}
				/>
				{current.aqi != null && (
					<Tile
						icon={<Leaf className={ICON} aria-hidden="true" />}
						label="Qualità aria"
						value={String(Math.round(current.aqi))}
						unit={tileAqi.label}
						unitClassName={tileAqi.className}
						scale={clampPct((current.aqi - 1) / 5)}
						note={
							current.air_quality ? (
								<>
									Dettaglio inquinanti <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
								</>
							) : (
								'Indice EPA, da 1 a 6'
							)
						}
						onClick={current.air_quality ? () => setAirOpen(true) : undefined}
						ariaLabel={`Qualità dell'aria ${Math.round(current.aqi)}, ${tileAqi.label}${current.air_quality ? ': dettaglio qualità dell’aria' : ''}`}
					/>
				)}
				<Tile
					icon={<Gauge className={ICON} aria-hidden="true" />}
					label="Pressione"
					value={current.pressure != null ? String(Math.round(current.pressure)) : '--'}
					unit="hPa"
					note={current.pressure != null ? pressureNote(current.pressure) : 'Non disponibile'}
					ariaLabel={`Pressione ${current.pressure != null ? Math.round(current.pressure) : 'non disponibile'} ettopascal`}
				/>
			</div>

			<Modal
				isOpen={airOpen}
				onClose={() => setAirOpen(false)}
				title={
					<>
						<span>Qualità dell&apos;aria</span>
						<span
							className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
							style={{ backgroundColor: detailAqi.color }}
						>
							{detailAqi.label}
						</span>
					</>
				}
			>
				{current.air_quality && <AirQualityPanel data={current.air_quality} explanation={airExplanation} />}
			</Modal>
		</>
	);
}

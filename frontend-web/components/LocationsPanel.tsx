'use client';

import { useState } from 'react';
import { Home, LocateFixed, Loader2, Star, Trash2 } from 'lucide-react';
import type { SavedLocation } from '@/lib/useLocations';
import SearchBar, { reverseGeocode } from './SearchBar';

interface LocationsPanelProps {
	/** Coordinate della località in vista, per segnarla nell'elenco. */
	current: { lat: number; lon: number } | null;
	homeLocation: SavedLocation | null;
	savedLocations: SavedLocation[];
	onSelect: (lat: number, lon: number, name: string) => void;
	onSetHome: (location: SavedLocation) => void;
	onRemoveHome: () => void;
	onRemoveSaved: (id: string) => void;
	isLoading?: boolean;
}

const same = (a: { lat: number; lon: number } | null, b: { lat: number; lon: number }) =>
	a != null && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;

/**
 * «Località»: cercare un luogo o tornare a uno salvato.
 *
 * Prima i luoghi salvati vivevano solo nel menu a tendina della ricerca, con la
 * «x» per rimuoverli che compariva al passaggio del mouse — su un telefono non
 * compariva mai. Qui sono un elenco vero, con azioni sempre visibili, e la
 * posizione del dispositivo è la prima riga, perché è la scelta più frequente.
 *
 * Niente temperatura accanto ai preferiti, come su iOS: servirebbe una
 * richiesta per ciascuno, e un numero inventato è peggio di nessun numero.
 */
export default function LocationsPanel({
	current,
	homeLocation,
	savedLocations,
	onSelect,
	onSetHome,
	onRemoveHome,
	onRemoveSaved,
	isLoading,
}: LocationsPanelProps) {
	const [locating, setLocating] = useState(false);
	const [geoError, setGeoError] = useState<string | null>(null);

	const locate = () => {
		if (!navigator.geolocation) {
			setGeoError('Questo browser non può leggere la posizione.');
			return;
		}
		setLocating(true);
		setGeoError(null);
		navigator.geolocation.getCurrentPosition(
			async (pos) => {
				const { latitude, longitude } = pos.coords;
				const name = await reverseGeocode(latitude, longitude);
				setLocating(false);
				onSelect(latitude, longitude, name);
			},
			() => {
				setLocating(false);
				setGeoError('Posizione non disponibile: controlla il permesso del browser.');
			},
			{ enableHighAccuracy: true, timeout: 10000 }
		);
	};

	// Casa prima, poi i preferiti, senza doppioni se casa è anche fra i preferiti.
	const rows = [
		...(homeLocation ? [{ loc: homeLocation, isHome: true }] : []),
		...savedLocations.filter((l) => !homeLocation || !same(homeLocation, l)).map((loc) => ({ loc, isHome: false })),
	];

	const iconButton = 'dt-icon-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl';

	return (
		<div className="mx-auto flex w-full max-w-[760px] flex-col gap-6">
			<div className="flex flex-col gap-2">
				<SearchBar onLocationSelect={onSelect} isLoading={isLoading} showSaved={false} placeholder="Città, paese o indirizzo" />
			</div>

			<section aria-labelledby="h-luoghi" className="flex flex-col gap-2.5">
				<div className="flex items-baseline justify-between gap-3">
					<h2 id="h-luoghi" className="card-label m-0">I tuoi luoghi</h2>
					<span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>Sincronizzati con l&apos;app iOS</span>
				</div>

				<ul className="glass m-0 flex list-none flex-col p-1.5">
					<li>
						<button
							type="button"
							onClick={locate}
							disabled={locating}
							className="dt-row flex min-h-[60px] w-full items-center gap-3.5 px-3 py-2 text-left disabled:opacity-70"
							style={{ color: 'var(--color-duet-ink)' }}
						>
							<span
								className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
								style={{ background: 'var(--color-duet-accent-soft)', color: 'var(--color-duet-accent-ink)' }}
								aria-hidden="true"
							>
								{locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
							</span>
							<span className="flex flex-1 flex-col">
								<span className="text-base font-semibold">Posizione attuale</span>
								<span className="text-[13px]" style={{ color: geoError ? 'var(--color-duet-red-ink)' : 'var(--color-duet-muted)' }}>
									{geoError ?? (locating ? 'Sto cercando la tua posizione…' : 'Chiede il permesso al browser')}
								</span>
							</span>
						</button>
					</li>

					{rows.map(({ loc, isHome }) => {
						const inView = same(current, loc);
						return (
							<li key={`${isHome ? 'home' : 'fav'}-${loc.id}`} className="flex items-center gap-1 pr-1" style={{ borderTop: '1px solid var(--color-duet-border)' }}>
								<button
									type="button"
									onClick={() => onSelect(loc.lat, loc.lon, loc.name)}
									className="dt-row flex min-h-[60px] min-w-0 flex-1 items-center gap-3.5 px-3 py-2 text-left"
									style={{ color: 'var(--color-duet-ink)' }}
									aria-current={inView ? 'true' : undefined}
								>
									<span
										className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
										style={{ background: 'var(--color-duet-surface-2)', color: isHome ? 'var(--color-duet-ink)' : 'var(--color-duet-amber-strong)' }}
										aria-hidden="true"
									>
										{isHome ? <Home className="h-[18px] w-[18px]" /> : <Star className="h-[18px] w-[18px]" />}
									</span>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="truncate text-base font-semibold">{loc.name}</span>
										<span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>{isHome ? 'Casa' : 'Preferito'}</span>
									</span>
									{inView && (
										<span
											className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
											style={{ background: 'var(--color-duet-accent-soft)', color: 'var(--color-duet-accent-ink)' }}
										>
											In vista
										</span>
									)}
								</button>
								{!isHome && (
									<button
										type="button"
										onClick={() => onSetHome(loc)}
										className={iconButton}
										style={{ color: 'var(--color-duet-muted)' }}
										aria-label={`Imposta ${loc.name} come casa`}
										title="Imposta come casa"
									>
										<Home className="h-[18px] w-[18px]" aria-hidden="true" />
									</button>
								)}
								<button
									type="button"
									onClick={() => (isHome ? onRemoveHome() : onRemoveSaved(loc.id))}
									className={iconButton}
									style={{ color: 'var(--color-duet-muted)' }}
									aria-label={isHome ? `Togli ${loc.name} come casa` : `Rimuovi ${loc.name} dai preferiti`}
									title={isHome ? 'Togli come casa' : 'Rimuovi dai preferiti'}
								>
									<Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
								</button>
							</li>
						);
					})}
				</ul>

				<p className="m-0 text-[13px] leading-snug" style={{ color: 'var(--color-duet-muted)' }}>
					{rows.length === 0
						? 'Nessun luogo salvato. Cerca una località e usa la stella in alto per tenerla qui.'
						: 'Senza accesso i luoghi restano su questo browser; con l’account arrivano anche sull’app iOS.'}
				</p>
			</section>
		</div>
	);
}

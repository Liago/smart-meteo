'use client';

import { useState } from 'react';
import { useSources } from '@/lib/hooks';
import { toggleSource } from '@/lib/api';
import type { WeatherSource } from '@/lib/types';
import type { TabDescriptor } from '@/lib/dashboard';
import AppShell from '@/components/shell/AppShell';

/**
 * Le voci della navigazione fuori dalla dashboard: senza una previsione non
 * si sa quali sezioni ci sono, quindi si elencano tutte e la dashboard, una
 * volta aperta, ricade da sola su una sezione esistente.
 */
const NAV: TabDescriptor[] = [
	{ id: 'oggi', label: 'Oggi' },
	{ id: 'settimana', label: 'Settimana' },
	{ id: 'perte', label: 'Per te' },
	{ id: 'localita', label: 'Località' },
	{ id: 'fonti', label: 'Fonti' },
];

interface Group {
	title: string;
	note: string;
	sources: WeatherSource[];
}

/**
 * Tre gruppi con tre significati diversi: i modelli numerici sono interrogati
 * uno per uno a Open-Meteo e contano come fonti indipendenti; i servizi meteo
 * sono fornitori commerciali; i riferimenti (peso 0) non entrano nella media,
 * e Meteostat serve a misurare l'errore delle altre. Mescolarli in un elenco
 * unico faceva sembrare uno «spento» ciò che è un osservatorio.
 */
function groupSources(sources: WeatherSource[]): Group[] {
	const models = sources.filter((s) => s.id.startsWith('open-meteo'));
	const reference = sources.filter((s) => !s.id.startsWith('open-meteo') && s.weight === 0);
	const services = sources.filter((s) => !s.id.startsWith('open-meteo') && s.weight !== 0);
	return [
		{ title: 'Modelli numerici', note: 'Interrogati uno per uno: ognuno conta come fonte indipendente', sources: models },
		{ title: 'Servizi meteo', note: 'Fornitori commerciali, ciascuno con la sua chiave', sources: services },
		{ title: 'Riferimento', note: 'Non entrano nella media', sources: reference },
	].filter((g) => g.sources.length > 0);
}

function Switch({ source, busy, onToggle }: { source: WeatherSource; busy: boolean; onToggle: () => void }) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={source.active}
			aria-label={`${source.active ? 'Disattiva' : 'Attiva'} ${source.name}`}
			onClick={onToggle}
			disabled={busy}
			className="relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50"
			style={{ background: source.active ? 'var(--color-duet-green)' : 'var(--color-duet-dry)' }}
		>
			<span
				className="inline-block h-[27px] w-[27px] rounded-full bg-white transition-transform duration-200"
				style={{ transform: `translateX(${source.active ? 22 : 2}px)`, boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}
			/>
		</button>
	);
}

export default function SourcesPage() {
	const { data, error, mutate } = useSources();
	const [updating, setUpdating] = useState<string | null>(null);
	const [toggleError, setToggleError] = useState<string | null>(null);

	const handleToggle = async (source: WeatherSource) => {
		setUpdating(source.id);
		setToggleError(null);
		try {
			await toggleSource(source.id, !source.active);
			await mutate();
		} catch (err: unknown) {
			setToggleError(err instanceof Error ? err.message : 'Errore durante aggiornamento');
		} finally {
			setUpdating(null);
		}
	};

	const activeCount = data?.sources.filter((s) => s.active && s.weight > 0).length ?? 0;

	return (
		<AppShell tabs={NAV} active="fonti">
			<main className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-4 pb-12 pt-6 sm:px-8 lg:px-12 lg:pt-8">
				<header className="flex flex-col gap-1.5">
					<h1 className="m-0 text-[30px] font-bold tracking-tight">Gestione fonti</h1>
					<p className="m-0 max-w-[70ch] text-[15px] leading-snug" style={{ color: 'var(--color-duet-muted)' }}>
						Disattivare una fonte la esclude dalla previsione aggregata. Il peso si adatta da solo: una fonte che ha sbagliato di più negli ultimi 30 giorni conta meno. Almeno una fonte deve restare attiva.
					</p>
				</header>

				{data && (
					<div className="glass flex flex-col gap-1 self-start px-5 py-4">
						<span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>Fonti attive nella media</span>
						<span className="text-[28px] font-semibold">
							{activeCount}{' '}
							<span className="text-base font-medium" style={{ color: 'var(--color-duet-muted)' }}>su {data.sources.length}</span>
						</span>
					</div>
				)}

				{toggleError && (
					<p role="alert" className="m-0 rounded-2xl px-4 py-3 text-sm" style={{ background: 'var(--color-duet-red-bg)', color: 'var(--color-duet-red-ink)' }}>
						{toggleError}
					</p>
				)}

				{error && (
					<div className="glass p-6 text-center">
						<p className="m-0 mb-2 font-semibold" style={{ color: 'var(--color-duet-red-ink)' }}>Impossibile caricare le fonti</p>
						<p className="m-0 text-sm" style={{ color: 'var(--color-duet-muted)' }}>{error.message}</p>
					</div>
				)}

				{!data && !error && (
					<div className="glass flex flex-col gap-4 p-5" aria-hidden="true">
						{Array.from({ length: 5 }).map((_, i) => (
							<div key={i} className="flex flex-col gap-2">
								<div className="skeleton h-5 w-40" />
								<div className="skeleton h-3 w-64" />
							</div>
						))}
					</div>
				)}

				{data &&
					groupSources(data.sources).map((group) => (
						<section key={group.title} className="flex flex-col gap-2.5" aria-label={group.title}>
							<div className="flex flex-wrap items-baseline justify-between gap-2">
								<h2 className="card-label m-0">{group.title}</h2>
								<span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>{group.note}</span>
							</div>
							<div className="glass overflow-x-auto">
								<table className="w-full min-w-[640px] border-collapse text-[15px]">
									<thead>
										<tr className="text-left text-xs" style={{ color: 'var(--color-duet-muted)' }}>
											<th scope="col" className="px-5 pb-2 pt-3.5 font-semibold">Fonte</th>
											<th scope="col" className="px-3 pb-2 pt-3.5 font-semibold">Peso</th>
											<th scope="col" className="px-3 pb-2 pt-3.5 font-semibold">Risposta</th>
											<th scope="col" className="px-5 pb-2 pt-3.5 text-right font-semibold">Attiva</th>
										</tr>
									</thead>
									<tbody>
										{group.sources.map((source) => (
											<tr key={source.id} style={{ borderTop: '1px solid var(--color-duet-border)' }}>
												<th scope="row" className="px-5 py-3 text-left font-normal">
													<span className="flex flex-col gap-0.5">
														<span className="font-semibold">{source.name}</span>
														<span
															className="text-[13px]"
															style={{ color: source.lastError ? 'var(--color-duet-red-ink)' : 'var(--color-duet-muted)' }}
														>
															{source.lastError ? `Errore: ${source.lastError}` : source.description}
														</span>
													</span>
												</th>
												<td className="px-3 py-3">
													<span className="flex items-center gap-2.5">
														<span className="relative h-1.5 w-[72px] rounded-full" style={{ background: 'var(--color-duet-surface-2)' }} aria-hidden="true">
															<span
																className="absolute inset-y-0 left-0 rounded-full"
																style={{
																	width: `${Math.min(source.weight / 1.2, 1) * 100}%`,
																	background: source.active ? 'var(--color-duet-accent)' : 'var(--color-duet-dry)',
																}}
															/>
														</span>
														{source.weight.toLocaleString('it-IT', { maximumFractionDigits: 2 })}
													</span>
												</td>
												<td className="px-3 py-3" style={{ color: 'var(--color-duet-muted)' }}>
													{source.lastResponseMs != null ? `${source.lastResponseMs} ms` : '—'}
												</td>
												<td className="px-5 py-2 text-right">
													<Switch source={source} busy={updating === source.id} onToggle={() => handleToggle(source)} />
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</section>
					))}
			</main>
		</AppShell>
	);
}

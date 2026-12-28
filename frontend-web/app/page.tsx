'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Home as HomeIcon, Layers, Settings, SlidersHorizontal, Star } from 'lucide-react';
import SearchBar from '@/components/SearchBar';
import DayNarrative from '@/components/DayNarrative';
import WeekView from '@/components/WeekView';
import HourlyForecast from '@/components/HourlyForecast';
import NextHourPrecipitation from '@/components/NextHourPrecipitation';
import InsightsGrid from '@/components/dashboard/InsightsGrid';
import ForYouSettings from '@/components/dashboard/ForYouSettings';
import ThemePicker from '@/components/shell/ThemePicker';
import SourcesIndicator from '@/components/SourcesIndicator';
import SkeletonLoader from '@/components/SkeletonLoader';
import ErrorFallback from '@/components/ErrorFallback';
import AuthButton from '@/components/AuthButton';
import WeatherAlerts from '@/components/WeatherAlerts';
import HourlyDetail from '@/components/HourlyDetail';
import LocationsPanel from '@/components/LocationsPanel';
import TodayHero from '@/components/today/TodayHero';
import ConditionTiles from '@/components/today/ConditionTiles';
import SunMoonCard from '@/components/today/SunMoonCard';
import ReliabilityCard from '@/components/today/ReliabilityCard';
import AppShell from '@/components/shell/AppShell';
import BrandMark from '@/components/shell/BrandMark';
import Modal from '@/components/ui/Modal';
import MetricSelect from '@/components/ui/MetricSelect';
import TodayBriefing from '@/components/claude/TodayBriefing';
import WeatherChat from '@/components/claude/WeatherChat';
import AppVersion from '@/components/AppVersion';
import type { MetricId } from '@/lib/metrics';
import { NO_DATA_TABS, availableTabs, rankInsights, weekDays, type TabId } from '@/lib/dashboard';
import { useHiddenInsights } from '@/lib/forYouPrefs';
import { buildDayNarrative } from '@/lib/narrative';
import { useDashboardTab } from '@/lib/useDashboardTab';
import { useAiEnabled, useAlerts, useBriefing, useForecast } from '@/lib/hooks';
import { useWeatherChat } from '@/lib/useWeatherChat';
import type { AstronomyData, WeatherAlert } from '@/lib/types';
import { useLocations } from '@/lib/useLocations';

/**
 * Giorno o notte adesso, dagli orari di alba e tramonto della risposta.
 * Senza astronomia si ricade sull'ora del browser dentro `TodayHero`.
 */
function isDaytime(astronomy?: AstronomyData): boolean | undefined {
	if (!astronomy?.sunrise || !astronomy?.sunset) return undefined;
	const now = Date.now();
	const sunrise = new Date(astronomy.sunrise).getTime();
	const sunset = new Date(astronomy.sunset).getTime();
	if (isNaN(sunrise) || isNaN(sunset)) return undefined;
	return now >= sunrise && now < sunset;
}

/** Titolo e sottotitolo delle sezioni che non sono «Oggi». */
const SECTION_COPY: Partial<Record<TabId, { title: string; lead: string }>> = {
	settimana: { title: 'Settimana', lead: 'Le barre usano la scala della settimana: si confrontano i giorni a colpo d’occhio.' },
	perte: { title: 'Per te', lead: 'In ordine di quanto contano oggi, non in un ordine fisso.' },
	localita: { title: 'Località', lead: 'Cerca un luogo o torna a uno che hai salvato.' },
	fonti: { title: 'Fonti', lead: 'La previsione è la media pesata delle fonti attive: chi ha sbagliato di più negli ultimi 30 giorni conta meno.' },
};

interface DetailState {
	date: string;
	metric: MetricId;
}

export default function Home() {
	/**
	 * Il luogo scelto in questa visita. Finché non se ne sceglie uno vale la
	 * località di casa: è un valore derivato, non copiato in uno stato da un
	 * effetto — così non c'è un primo render vuoto prima che «casa» arrivi.
	 */
	const [selected, setSelected] = useState<{ lat: number; lon: number; name: string } | null>(null);
	/** Dettaglio orario aperto: giorno (YYYY-MM-DD) e metrica. Null = chiuso. */
	const [detail, setDetail] = useState<DetailState | null>(null);
	/** Fogli aperti: «Personalizza» di Per te e le impostazioni del telefono. */
	const [customizeOpen, setCustomizeOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [chatOpen, setChatOpen] = useState(false);
	const [hiddenInsights, setInsightVisible] = useHiddenInsights();

	const {
		homeLocation,
		savedLocations,
		saveHomeLocation,
		removeHomeLocation,
		addSavedLocation,
		removeSavedLocation,
		isSaved,
		isHome,
	} = useLocations();

	const place = selected ?? (homeLocation ? { lat: homeLocation.lat, lon: homeLocation.lon, name: homeLocation.name } : null);
	const coords = place ? { lat: place.lat, lon: place.lon } : null;
	const locationName = place?.name ?? '';

	/*
	  Le sezioni dipendono dalla risposta: una località di montagna ha la
	  scheda neve e non quella mare. Memoizzate sull'oggetto della risposta,
	  altrimenti ogni render ne creerebbe una lista nuova.
	*/
	const { data, error, isLoading, mutate } = useForecast(coords?.lat ?? null, coords?.lon ?? null);

	// I testi di Claude arrivano dopo la previsione, che non li aspetta: chiesti
	// insieme, il backend la calcolerebbe due volte.
	const aiEnabled = useAiEnabled();
	const { briefing, isLoading: isBriefingLoading } = useBriefing(aiEnabled && data != null, coords?.lat ?? null, coords?.lon ?? null);
	const chat = useWeatherChat();

	const tabs = useMemo(() => (data ? availableTabs(data, undefined, hiddenInsights) : NO_DATA_TABS), [data, hiddenInsights]);
	const [tab, setTab] = useDashboardTab(tabs);

	const handleLocationSelect = (lat: number, lon: number, name: string) => {
		setSelected({ lat, lon, name });
		// Scelto un luogo dalla sezione Località si torna a Oggi, come su iOS.
		if (tab === 'localita') setTab('oggi');
	};

	const currentIsHome = coords ? isHome(coords.lat, coords.lon) : false;
	const currentIsSaved = coords ? isSaved(coords.lat, coords.lon) : false;

	const handleToggleHome = () => {
		if (!place) return;
		if (currentIsHome) {
			// Togliendo «casa» al luogo in vista lo si tiene comunque a schermo:
			// senza, la vista ricadrebbe sul benvenuto.
			setSelected(place);
			removeHomeLocation();
		} else saveHomeLocation({ id: `${place.lat}-${place.lon}`, name: place.name, lat: place.lat, lon: place.lon });
	};

	const handleToggleSave = () => {
		if (!coords) return;
		if (currentIsSaved) {
			const loc = savedLocations.find((l) => l.lat === coords.lat && l.lon === coords.lon);
			if (loc) removeSavedLocation(loc.id);
		} else {
			addSavedLocation({ id: `${coords.lat}-${coords.lon}`, name: locationName, lat: coords.lat, lon: coords.lon });
		}
	};

	// Allerte dal database, indipendenti dalla previsione
	const { data: alertsData } = useAlerts(coords?.lat ?? null, coords?.lon ?? null);

	// Unione delle allerte della previsione e del database, senza doppioni
	const allAlerts: WeatherAlert[] = (() => {
		const merged = new Map<string, WeatherAlert>();
		for (const a of data?.alerts || []) merged.set(a.id, a);
		for (const a of alertsData?.alerts || []) {
			// Le allerte dal DB hanno un formato diverso, le si riporta al tipo comune
			const dbAlert = a as WeatherAlert & Record<string, unknown>;
			const key = (dbAlert.external_alert_id as string) || dbAlert.id;
			if (!merged.has(key)) {
				merged.set(key, {
					...dbAlert,
					id: key,
					description: (dbAlert.message as string) || dbAlert.description || '',
					effectiveTime: (dbAlert.effective_time as string) || dbAlert.effectiveTime || '',
					expireTime: (dbAlert.expire_time as string) || dbAlert.expireTime || '',
				});
			}
		}
		return Array.from(merged.values()).filter((a) => !a.expireTime || new Date(a.expireTime) > new Date());
	})();

	const todayKey = new Date().toLocaleDateString('sv-SE');
	const today = data ? weekDays(data.daily).find((d) => d.date.slice(0, 10) === todayKey) : undefined;
	const narrative = useMemo(
		() => (data ? buildDayNarrative({ current: data.current, hourly: data.hourly, daily: data.daily, astronomy: data.astronomy }) : null),
		[data]
	);

	const openDetail = (date: string, metric: MetricId = 'precipitation') => setDetail({ date, metric });

	const updatedAt = data
		? new Date(data.generated_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
		: null;
	const section = SECTION_COPY[tab];
	const iconButton = 'dt-icon-btn inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40';
	const iconButtonStyle = { background: 'var(--color-duet-surface)', boxShadow: 'var(--shadow-card)' };

	return (
		<AppShell tabs={tabs} active={tab} onSelect={setTab}>
			<main className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-4 pb-12 pt-5 sm:px-8 sm:pt-7 lg:gap-7 lg:px-12">
				<header className="flex flex-wrap items-center gap-x-4 gap-y-3">
					<div className="order-1 flex min-w-0 flex-1 items-center gap-3">
						<div className="flex min-w-0 flex-col">
							<h1 className="m-0 min-w-0 text-[26px] font-bold leading-tight tracking-tight sm:text-[30px]">
								<a
									href="#localita"
									onClick={(e) => {
										e.preventDefault();
										setTab('localita');
									}}
									className="inline-flex min-h-11 max-w-full items-center gap-2 no-underline"
									style={{ color: 'var(--color-duet-ink)' }}
									aria-label={locationName ? `${locationName}, cambia località` : 'Scegli una località'}
								>
									{currentIsHome && <HomeIcon className="h-5 w-5 shrink-0" fill="currentColor" aria-hidden="true" />}
									<span className="truncate">{locationName || 'Smart Meteo'}</span>
									<ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--color-duet-muted)' }} aria-hidden="true" />
								</a>
							</h1>
							{data && updatedAt && (
								<span className="text-sm" style={{ color: 'var(--color-duet-muted)' }}>
									Aggiornato alle {updatedAt} · {data.sources_used.length} fonti
								</span>
							)}
						</div>
					</div>


					<div className="order-2 flex shrink-0 items-center gap-2 lg:hidden">
						{/* Su telefono la barra laterale non c'è: Fonti e account salgono qui */}
						<a
							href="#fonti"
							onClick={(e) => {
								e.preventDefault();
								setTab('fonti');
							}}
							className={`${iconButton} lg:hidden`}
							style={{ ...iconButtonStyle, color: tab === 'fonti' ? 'var(--color-duet-accent-ink)' : 'var(--color-duet-muted)' }}
							aria-label="Fonti"
							aria-current={tab === 'fonti' ? 'page' : undefined}
						>
							<Layers className="h-[19px] w-[19px]" aria-hidden="true" />
						</a>
						<button
							type="button"
							onClick={() => setSettingsOpen(true)}
							className={iconButton}
							style={{ ...iconButtonStyle, color: 'var(--color-duet-muted)' }}
							aria-label="Impostazioni"
							aria-haspopup="dialog"
						>
							<Settings className="h-[19px] w-[19px]" aria-hidden="true" />
						</button>
						<span className="lg:hidden">
							<AuthButton variant="compact" />
						</span>
					</div>

					<div className="order-3 flex w-full items-center gap-2 md:order-2 md:w-auto md:flex-none">
						{tab !== 'localita' && (
							<div className="min-w-0 flex-1 md:w-[360px] md:flex-none">
								<SearchBar
									onLocationSelect={handleLocationSelect}
									isLoading={isLoading}
									savedLocations={savedLocations}
									homeLocation={homeLocation}
									onRemoveHome={removeHomeLocation}
									onRemoveSaved={removeSavedLocation}
								/>
							</div>
						)}
						<button
							type="button"
							onClick={handleToggleHome}
							disabled={!coords}
							className={iconButton}
							style={{ ...iconButtonStyle, color: currentIsHome ? 'var(--color-duet-accent-ink)' : 'var(--color-duet-muted)' }}
							title={currentIsHome ? 'Rimuovi da Home' : 'Imposta come Home'}
							aria-label={currentIsHome ? 'Rimuovi da Home' : 'Imposta come Home'}
							aria-pressed={currentIsHome}
						>
							<HomeIcon className="h-[19px] w-[19px]" fill={currentIsHome ? 'currentColor' : 'none'} aria-hidden="true" />
						</button>
						<button
							type="button"
							onClick={handleToggleSave}
							disabled={!coords}
							className={iconButton}
							style={{ ...iconButtonStyle, color: currentIsSaved ? 'var(--color-duet-amber-strong)' : 'var(--color-duet-muted)' }}
							title={currentIsSaved ? 'Rimuovi dai preferiti' : 'Salva nei preferiti'}
							aria-label={currentIsSaved ? 'Rimuovi dai preferiti' : 'Salva nei preferiti'}
							aria-pressed={currentIsSaved}
						>
							<Star className="h-[19px] w-[19px]" fill={currentIsSaved ? 'currentColor' : 'none'} aria-hidden="true" />
						</button>
					</div>
				</header>

				{section && (
					<div className="flex flex-wrap items-end justify-between gap-3">
						<div className="flex min-w-0 flex-col gap-1">
							<h2 className="m-0 text-[28px] font-bold tracking-tight">{section.title}</h2>
							<p className="m-0 max-w-[70ch] text-[15px] leading-snug" style={{ color: 'var(--color-duet-muted)' }}>{section.lead}</p>
						</div>
						{tab === 'perte' && data && (
							<button
								type="button"
								onClick={() => setCustomizeOpen(true)}
								aria-haspopup="dialog"
								className="dt-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[15px] font-medium"
								style={{ background: 'var(--color-duet-surface)', boxShadow: 'var(--shadow-card)', color: 'var(--color-duet-ink)' }}
							>
								<SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
								Personalizza
							</button>
						)}
					</div>
				)}

				{tab === 'localita' && (
					<LocationsPanel
						current={coords}
						homeLocation={homeLocation}
						savedLocations={savedLocations}
						onSelect={handleLocationSelect}
						onSetHome={(loc) => saveHomeLocation(loc)}
						onRemoveHome={removeHomeLocation}
						onRemoveSaved={removeSavedLocation}
						isLoading={isLoading}
					/>
				)}

				{tab !== 'localita' && !coords && !data && (
					<section className="glass flex flex-col items-center gap-4 px-6 py-12 text-center">
						<BrandMark size={64} />
						<h2 className="hig-title-2 m-0">Benvenuto su Smart Meteo</h2>
						<p className="hig-subhead m-0 max-w-sm" style={{ color: 'var(--color-duet-muted)' }}>
							Cerca una località qui sopra o usa la tua posizione: la previsione mette insieme più modelli e servizi meteo, pesati su quanto ci hanno preso davvero.
						</p>
						<a
							href="#localita"
							onClick={(e) => {
								e.preventDefault();
								setTab('localita');
							}}
							className="dt-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-[15px] font-semibold no-underline"
							style={{ background: 'var(--color-duet-accent)', color: 'var(--color-duet-surface)' }}
						>
							Scegli una località
							<ChevronRight className="h-4 w-4" aria-hidden="true" />
						</a>
					</section>
				)}

				{tab !== 'localita' && isLoading && <SkeletonLoader />}

				{tab !== 'localita' && error && (
					<ErrorFallback message={error.message || 'Impossibile caricare le previsioni'} onRetry={() => mutate()} />
				)}

				{data && !isLoading && tab !== 'localita' && (
					<div id={`dashboard-panel-${tab}`} className="flex flex-col gap-6 lg:gap-7">
						{tab === 'oggi' && (
							<>
								<div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
									<TodayHero
										current={data.current}
										today={today}
										tomorrow={narrative?.tomorrow}
										tomorrowCode={narrative?.tomorrowCode}
										isDay={isDaytime(data.astronomy)}
										onOpenWeek={() => setTab('settimana')}
									/>
									{/*
									  Allerte e pioggia al minuto accanto alla temperatura:
									  se piove fra dodici minuti, o c'è un'allerta, non deve
									  costare uno scorrimento saperlo. Tutte le allerte, non
									  solo le severe: il revamp le toglie da dietro il badge.
									*/}
									<div className="flex min-w-0 flex-col gap-4">
										{allAlerts.length > 0 && (
											<div id="dashboard-alerts">
												<WeatherAlerts alerts={allAlerts} explanations={briefing?.alerts} />
											</div>
										)}
										<NextHourPrecipitation data={data.forecastNextHour} />
									</div>
								</div>

								{aiEnabled && (
									<TodayBriefing briefing={briefing} isLoading={isBriefingLoading} onAsk={() => setChatOpen(true)} />
								)}

								{data.hourly && (
									<HourlyForecast
										hourly={data.hourly}
										astronomy={data.astronomy}
										onPrecipitationClick={(isoTime) => openDetail(isoTime.slice(0, 10))}
										onOpenDetail={() => openDetail(todayKey)}
									/>
								)}

								<ConditionTiles
									current={data.current}
									today={today}
									onOpenMetric={data.hourly ? (metric) => openDetail(todayKey, metric) : undefined}
									airExplanation={briefing?.air}
								/>

								<DayNarrative
									current={data.current}
									hourly={data.hourly}
									daily={data.daily}
									astronomy={data.astronomy}
									adviceOnly={briefing != null}
								/>

								<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
									<SunMoonCard astronomy={data.astronomy} />
									<ReliabilityCard
										confidence={data.confidence}
										sourcesCount={data.sources_used.length}
										onOpen={() => setTab('fonti')}
									/>
								</div>
							</>
						)}

						{tab === 'settimana' && (
							<WeekView
								daily={data.daily}
								hourly={data.hourly}
								astronomy={data.astronomy}
								onOpenDetail={(date) => openDetail(date)}
							/>
						)}

						{tab === 'perte' && <InsightsGrid data={data} hidden={hiddenInsights} onCustomize={() => setCustomizeOpen(true)} />}

						{tab === 'fonti' && (
							<>
								<SourcesIndicator sources={data.sources_used} confidence={data.confidence} explanation={briefing?.sources} />
								<Link
									href="/sources"
									className="glass dt-card-link flex items-center gap-4 p-5 no-underline"
									style={{ color: 'var(--color-duet-ink)' }}
								>
									<span
										className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
										style={{ background: 'var(--color-duet-accent-soft)', color: 'var(--color-duet-accent-ink)' }}
										aria-hidden="true"
									>
										<Layers className="h-[22px] w-[22px]" />
									</span>
									<span className="flex flex-1 flex-col gap-0.5">
										<span className="text-[17px] font-semibold">Gestisci le fonti</span>
										<span className="text-sm" style={{ color: 'var(--color-duet-muted)' }}>
											Attiva o disattiva i singoli modelli e servizi. Serve l&apos;accesso.
										</span>
									</span>
									<ChevronRight className="h-5 w-5 shrink-0" style={{ color: 'var(--color-duet-muted)' }} aria-hidden="true" />
								</Link>
							</>
						)}
					</div>
				)}

				{data && !isLoading && (
					<>
						{/* Il modale vive in un portal su document.body: la posizione qui è indifferente */}
						<Modal
							isOpen={detail !== null}
							onClose={() => setDetail(null)}
							title={
								detail ? (
									<MetricSelect value={detail.metric} onChange={(metric) => setDetail((d) => (d ? { ...d, metric } : d))} />
								) : undefined
							}
						>
							{data.hourly && detail && (
								<HourlyDetail hourly={data.hourly} daily={data.daily} initialDate={detail.date} metric={detail.metric} />
							)}
						</Modal>

						<Modal isOpen={customizeOpen} onClose={() => setCustomizeOpen(false)} title="Personalizza Per te">
							<ForYouSettings
								hidden={hiddenInsights}
								available={rankInsights(data).map((c) => c.id)}
								onToggle={setInsightVisible}
							/>
						</Modal>

						{/* Orario e versione: le due informazioni diagnostiche, insieme */}
						<p className="m-0 text-center text-xs" style={{ color: 'var(--color-duet-muted)' }}>
							Aggiornato: {new Date(data.generated_at).toLocaleString('it-IT')}
							{' - '}
							<AppVersion />
						</p>
					</>
				)}
				{place && (
					<Modal isOpen={chatOpen} onClose={() => setChatOpen(false)} title="Chiedi a Claude">
						<WeatherChat chat={chat} place={{ lat: place.lat, lon: place.lon, name: place.name || null }} />
					</Modal>
				)}
				{/*
				  Le impostazioni del telefono: la barra laterale lì non c'è, e con
				  lei sparivano «Aspetto» e la gestione delle fonti.
				*/}
				<Modal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} title="Impostazioni">
					<div className="flex flex-col gap-6">
						<ThemePicker />
						<div className="flex flex-col">
							{data && (
								<button
									type="button"
									onClick={() => {
										setSettingsOpen(false);
										setTab('perte');
										setCustomizeOpen(true);
									}}
									className="dt-row flex min-h-12 items-center justify-between gap-3 px-1 text-left text-base"
								>
									Schede di Per te
									<ChevronRight className="h-4 w-4" style={{ color: 'var(--color-duet-muted)' }} aria-hidden="true" />
								</button>
							)}
							<Link
								href="/sources"
								className="dt-row flex min-h-12 items-center justify-between gap-3 px-1 text-base no-underline"
								style={{ color: 'var(--color-duet-ink)', borderTop: data ? '1px solid var(--color-duet-border)' : undefined }}
							>
								Gestione fonti
								<ChevronRight className="h-4 w-4" style={{ color: 'var(--color-duet-muted)' }} aria-hidden="true" />
							</Link>
						</div>
						<p className="m-0 text-xs" style={{ color: 'var(--color-duet-muted)' }}>
							<AppVersion />
						</p>
					</div>
				</Modal>
			</main>
		</AppShell>
	);
}

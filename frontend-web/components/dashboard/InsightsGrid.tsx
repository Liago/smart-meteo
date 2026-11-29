'use client';

import type { ForecastResponse } from '@/lib/types';
import { rankInsights, type InsightId } from '@/lib/dashboard';
import { INSIGHT_INFO } from '@/lib/forYouPrefs';
import ActivitiesPanel from '@/components/ActivitiesPanel';
import AirQualitySummary from '@/components/AirQualitySummary';
import GardenPanel from '@/components/GardenPanel';
import PollenPanel from '@/components/PollenPanel';
import SeaPanel from '@/components/SeaPanel';
import SkyPanel from '@/components/SkyPanel';
import SnowPanel from '@/components/SnowPanel';
import SolarPanel from '@/components/SolarPanel';

interface InsightsGridProps {
	data: ForecastResponse;
	/** Schede spente dall'utente in «Personalizza». */
	hidden?: InsightId[];
	/** Apre «Personalizza». */
	onCustomize?: () => void;
}

/**
 * La griglia di «Per te».
 *
 * Prima le otto schede erano otto righe di JSX in ordine fisso, e un ordine
 * fisso è sbagliato tutto l'anno: a gennaio metteva il mare sopra la gelata, a
 * luglio i pollini sotto il fotovoltaico. Qui l'ordine lo decide
 * `rankInsights`, che è una funzione pura e ha i suoi test — la griglia si
 * limita a montare i pannelli nell'ordine che riceve.
 *
 * I pannelli restano quelli di prima, con la loro regola di visibilità
 * (`if (!sea) return null`) intatta: la classifica decide *dove* stanno, mai
 * *se* ci sono. Duplicare la decisione di visibilità qui significherebbe
 * doverla tenere allineata in due posti, ed è la classe di errore per cui il
 * badge direbbe cinque e la griglia ne mostrerebbe quattro.
 */
export default function InsightsGrid({ data, hidden = [], onCustomize }: InsightsGridProps) {
	const panels: Record<InsightId, React.ReactNode> = {
		snow: <SnowPanel snow={data.snow} />,
		air: <AirQualitySummary data={data.current} sourcesCount={data.sources_used.length} />,
		pollen: <PollenPanel pollen={data.pollen} />,
		sea: <SeaPanel sea={data.sea} />,
		garden: <GardenPanel garden={data.garden} />,
		activities: <ActivitiesPanel activities={data.activities} />,
		sky: <SkyPanel sky={data.sky} />,
		solar: <SolarPanel solar={data.solar} />,
	};

	const ranked = rankInsights(data);
	const ordered = ranked.filter((card) => !hidden.includes(card.id));
	const hiddenToday = ranked.filter((card) => hidden.includes(card.id));

	/*
	  Le schede che oggi non ci sono, dette per nome: senza, chi cerca il mare
	  a Milano non sa se manca il dato o se ha sbagliato posto. La neve non si
	  elenca — il backend la manda solo quando c'è qualcosa da dire, quindi la
	  sua assenza è il caso normale per otto mesi l'anno. Una scheda spenta
	  dall'utente non si elenca fra le mancanti: non la vuole vedere.
	*/
	const missing: string[] = [];
	if (!data.sea && !hidden.includes('sea')) missing.push('Mare: località nell’entroterra');
	if ((!data.pollen || data.pollen.length === 0) && !hidden.includes('pollen'))
		missing.push('Pollini: fuori stagione o fuori copertura');

	const customize = onCustomize && (
		<button
			type="button"
			onClick={onCustomize}
			className="font-semibold underline-offset-2 hover:underline"
			style={{ color: 'var(--color-duet-accent-ink)' }}
		>
			Personalizza
		</button>
	);

	return (
		<div className="flex flex-col gap-5">
			{ordered.length === 0 && hiddenToday.length > 0 ? (
				<div className="glass flex flex-col items-start gap-2 p-6">
					<h3 className="m-0 text-lg font-semibold">Hai nascosto tutte le schede di oggi</h3>
					<p className="m-0 text-[15px]" style={{ color: 'var(--color-duet-muted)' }}>
						Riaccendile da {customize ?? '«Personalizza»'}.
					</p>
				</div>
			) : (
				<div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
					{ordered.map((card, index) => (
						// La prima è la più urgente: occupa la riga intera, così la
						// classifica si vede anche senza leggere i titoli.
						<div key={card.id} className={index === 0 && ordered.length > 1 ? 'md:col-span-2 xl:col-span-3' : undefined}>
							{panels[card.id]}
						</div>
					))}
				</div>
			)}
			{(missing.length > 0 || hiddenToday.length > 0) && (
				<div
					className="flex flex-col gap-1.5 rounded-2xl px-4 py-3 text-sm"
					style={{ border: '1px dashed var(--color-duet-border-strong)', color: 'var(--color-duet-muted)' }}
				>
					{missing.length > 0 && (
						<p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1">
							<strong className="font-semibold" style={{ color: 'var(--color-duet-ink)' }}>Oggi senza dati</strong>
							{missing.map((m) => (
								<span key={m}>{m}</span>
							))}
						</p>
					)}
					{hiddenToday.length > 0 && (
						<p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1">
							<strong className="font-semibold" style={{ color: 'var(--color-duet-ink)' }}>Nascoste da te</strong>
							<span>{hiddenToday.map((c) => INSIGHT_INFO[c.id].label).join(', ')}</span>
							{customize}
						</p>
					)}
				</div>
			)}
		</div>
	);
}

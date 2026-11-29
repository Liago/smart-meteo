'use client';

import type { InsightId } from '@/lib/dashboard';
import { INSIGHT_INFO, INSIGHT_ORDER } from '@/lib/forYouPrefs';
import Switch from '../ui/Switch';

interface ForYouSettingsProps {
	hidden: InsightId[];
	/** Le schede per cui oggi il backend ha mandato dati. */
	available: InsightId[];
	onToggle: (id: InsightId, visible: boolean) => void;
}

/**
 * «Personalizza»: quali schede di Per te mostrare.
 *
 * Solo acceso o spento, non l'ordine: l'ordine lo decide quanto conta una
 * scheda oggi. Le schede senza dati oggi restano nell'elenco — spegnere il
 * mare a Milano ha senso per chi non vuole vederlo nemmeno a Genova — ma
 * dichiarano che oggi non comparirebbero comunque.
 */
export default function ForYouSettings({ hidden, available, onToggle }: ForYouSettingsProps) {
	return (
		<div className="flex flex-col gap-4">
			<p className="m-0 text-[15px] leading-snug" style={{ color: 'var(--color-duet-muted)' }}>
				Le schede accese compaiono in Per te in ordine di quanto contano oggi. Quelle spente non compaiono e non entrano nel numero accanto alla voce.
			</p>
			<ul className="m-0 flex list-none flex-col p-0">
				{INSIGHT_ORDER.map((id, i) => {
					const info = INSIGHT_INFO[id];
					const visible = !hidden.includes(id);
					const today = available.includes(id);
					return (
						<li
							key={id}
							className="flex items-center gap-4 py-3"
							style={{ borderTop: i === 0 ? undefined : '1px solid var(--color-duet-border)' }}
						>
							<span className="flex min-w-0 flex-1 flex-col gap-0.5">
								<span className="text-base font-semibold">{info.label}</span>
								<span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>
									{info.description}
									{!today && ' · oggi senza dati'}
								</span>
							</span>
							<Switch
								checked={visible}
								onChange={() => onToggle(id, !visible)}
								label={`${visible ? 'Nascondi' : 'Mostra'} ${info.label}`}
							/>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

import { CalendarDays, Layers, MapPin, Sparkles, Sun, type LucideIcon } from 'lucide-react';
import type { TabId } from '@/lib/dashboard';

/** L'icona di ogni sezione, la stessa nella barra laterale e in quella dei tab. */
export const TAB_ICONS: Record<TabId, LucideIcon> = {
	oggi: Sun,
	settimana: CalendarDays,
	perte: Sparkles,
	localita: MapPin,
	fonti: Layers,
};

/**
 * Dove porta una voce.
 *
 * Sulla dashboard le sezioni sono ancore dell'URL (`#settimana`), lette da
 * `useDashboardTab`: cambiare sezione non ricarica la previsione né perde la
 * località scelta. Dalle altre pagine (login, gestione fonti) la stessa voce
 * deve invece tornare alla dashboard, quindi l'indirizzo è `/#settimana`.
 */
export function tabHref(id: TabId, onDashboard: boolean): string {
	return onDashboard ? `#${id}` : `/#${id}`;
}

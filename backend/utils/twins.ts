/**
 * Fonti gemelle: provider diversi che ridistribuiscono lo stesso dato.
 *
 * La media pesata presume che ogni fonte porti un'informazione sua. Quando due
 * provider servono lo stesso numero, quel numero vota due volte: sposta la media
 * verso di sé e gonfia l'indice di consenso, perché due copie sembrano due fonti
 * che concordano.
 *
 * Non si toglie nessuna delle due: ognuna porta campi che l'altra non ha
 * (l'indice EPA dell'aria WeatherAPI, la probabilità di tuono WWO) ed è la
 * riserva dell'altra quando non risponde.
 *
 * Funzioni pure, testabili senza rete né database.
 */

/**
 * Gruppi di fonti che valgono un voto solo.
 *
 * WeatherAPI e WorldWeatherOnline: sui 24 confronti del 27 dicembre 2026 non
 * differiscono mai di più di 0,5 °C, cioè quanto basta a spiegare
 * l'arrotondamento al grado di WWO, e i loro errori hanno correlazione 0,92.
 * Una fonte compare in un gruppo soltanto.
 */
export const TWIN_GROUPS: readonly (readonly string[])[] = [
	['weatherapi', 'worldweatheronline'],
];

/** Un valore o un voto che ricorda da quale fonte arriva. */
export interface SourcedItem {
	source: string;
	weight: number;
	val?: number;
	code?: string;
}

/** Gli aggregatori scartano questi elementi: una gemella così è come assente. */
function counts(item: SourcedItem): boolean {
	if (!Number.isFinite(item.weight) || item.weight <= 0) return false;
	if ('val' in item) return Number.isFinite(item.val);
	return item.code != null && item.code !== '';
}

/**
 * Divide il peso fra le gemelle presenti nella stessa lista.
 *
 * Si applica alla lista di **una singola grandezza** e non alla fonte intera: se
 * WWO risponde ma non dà la raffica, per la raffica WeatherAPI è sola e deve
 * pesare per intero. Dimezzarla ovunque perderebbe peso senza togliere alcun
 * doppione.
 *
 * Ogni gemella tiene il proprio peso diviso per il numero di gemelle presenti:
 * insieme valgono la media dei loro pesi, cioè una fonte sola, e la più precisa
 * continua a contare di più.
 */
export function splitTwinWeights<T extends SourcedItem>(items: T[]): T[] {
	let result = items;
	for (const group of TWIN_GROUPS) {
		const present = new Set(
			items.filter((i) => group.includes(i.source) && counts(i)).map((i) => i.source)
		);
		if (present.size < 2) continue;
		result = result.map((i) =>
			present.has(i.source) ? { ...i, weight: i.weight / present.size } : i
		);
	}
	return result;
}

/** Applica `splitTwinWeights` a ogni lista di un contenitore di grandezze. */
export function splitTwinWeightsIn<T extends object>(lists: T): T {
	return Object.fromEntries(
		Object.entries(lists).map(([key, items]) => [key, splitTwinWeights(items as SourcedItem[])])
	) as T;
}

/** Quante voci indipendenti ci sono fra le fonti: le gemelle ne fanno una. */
export function countIndependentSources(sources: string[]): number {
	const voices = new Set(
		sources.map((source) => {
			const group = TWIN_GROUPS.find((g) => g.includes(source));
			return group ? group.join('+') : source;
		})
	);
	return voices.size;
}

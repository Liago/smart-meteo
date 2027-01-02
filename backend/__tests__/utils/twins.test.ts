/**
 * Divisione del peso fra fonti che ridistribuiscono lo stesso dato.
 */

import {
	countIndependentSources,
	splitTwinWeights,
	splitTwinWeightsIn,
	TWIN_GROUPS,
} from '../../utils/twins';

const pesi = (items: { source: string; weight: number }[]) =>
	Object.fromEntries(items.map((i) => [i.source, i.weight]));

describe('splitTwinWeights', () => {
	it('dimezza il peso di entrambe e non tocca le altre', () => {
		const res = splitTwinWeights([
			{ source: 'weatherapi', val: 10, weight: 1 },
			{ source: 'worldweatheronline', val: 10, weight: 1 },
			{ source: 'tomorrow.io', val: 12, weight: 1.2 },
		]);

		expect(pesi(res)).toEqual({ weatherapi: 0.5, worldweatheronline: 0.5, 'tomorrow.io': 1.2 });
	});

	it('la gemella più precisa continua a contare di più', () => {
		const res = pesi(splitTwinWeights([
			{ source: 'weatherapi', val: 10, weight: 0.8 },
			{ source: 'worldweatheronline', val: 10, weight: 0.4 },
		]));

		expect(res['weatherapi']).toBeCloseTo(0.4);
		expect(res['worldweatheronline']).toBeCloseTo(0.2);
	});

	it('una gemella sola resta a peso pieno', () => {
		const items = [{ source: 'worldweatheronline', val: 10, weight: 1 }];
		expect(splitTwinWeights(items)).toEqual(items);
	});

	it.each([
		['un valore non finito', { source: 'worldweatheronline', val: NaN, weight: 1 }],
		['un peso nullo', { source: 'worldweatheronline', val: 10, weight: 0 }],
	])('%s conta come gemella assente', (_caso, gemella) => {
		const res = splitTwinWeights([{ source: 'weatherapi', val: 10, weight: 1 }, gemella]);
		expect(res[0]!.weight).toBe(1);
	});

	it('un voto senza codice conta come gemella assente', () => {
		const res = splitTwinWeights([
			{ source: 'weatherapi', code: 'rain', weight: 1 },
			{ source: 'worldweatheronline', code: '', weight: 1 },
		]);
		expect(res[0]!.weight).toBe(1);
	});

	it('più valori della stessa fonte nello stesso slot non sono una gemella', () => {
		const res = splitTwinWeights([
			{ source: 'weatherapi', val: 10, weight: 1 },
			{ source: 'weatherapi', val: 11, weight: 1 },
		]);
		expect(res.map((i) => i.weight)).toEqual([1, 1]);
	});

	it('non modifica la lista ricevuta', () => {
		const items = [
			{ source: 'weatherapi', val: 10, weight: 1 },
			{ source: 'worldweatheronline', val: 10, weight: 1 },
		];
		splitTwinWeights(items);
		expect(items.map((i) => i.weight)).toEqual([1, 1]);
	});
});

describe('splitTwinWeightsIn', () => {
	it('decide grandezza per grandezza', () => {
		const wa = { source: 'weatherapi', val: 10, weight: 1 };
		const wwo = { source: 'worldweatheronline', val: 10, weight: 1 };

		const res = splitTwinWeightsIn({ temp: [wa, wwo], gust: [wa] });

		expect(res.temp.map((i) => i.weight)).toEqual([0.5, 0.5]);
		expect(res.gust[0]!.weight).toBe(1);
	});
});

describe('countIndependentSources', () => {
	it('conta le gemelle una volta sola', () => {
		expect(countIndependentSources(['weatherapi', 'worldweatheronline', 'tomorrow.io'])).toBe(2);
	});

	it('senza gemelle coincide con il numero di fonti', () => {
		expect(countIndependentSources(['weatherapi', 'tomorrow.io'])).toBe(2);
		expect(countIndependentSources([])).toBe(0);
	});
});

it('una fonte sta in un gruppo soltanto', () => {
	const ids = TWIN_GROUPS.flat();
	expect(new Set(ids).size).toBe(ids.length);
});

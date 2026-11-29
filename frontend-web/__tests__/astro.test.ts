import { dayLength, formatMoonTime, isWaxing, litPath, sunProgress } from '@/lib/astro';

/**
 * I calcoli della scheda «Sole e luna». Funzioni pure: nessun orologio da
 * fermare, l'istante si passa come argomento.
 */

describe('sunProgress', () => {
	const rise = '2026-11-29T07:41:00';
	const set = '2026-11-29T16:43:00';

	it('a metà fra alba e tramonto il sole è a metà percorso', () => {
		const mid = (new Date(rise).getTime() + new Date(set).getTime()) / 2;
		expect(sunProgress(rise, set, mid)).toBeCloseTo(0.5);
	});

	it('prima dell alba aspetta all inizio, dopo il tramonto sta alla fine', () => {
		// A mezzanotte il sole non è «all'alba» né a metà strada.
		expect(sunProgress(rise, set, new Date('2026-11-29T03:00:00').getTime())).toBe(0);
		expect(sunProgress(rise, set, new Date('2026-11-29T22:00:00').getTime())).toBe(1);
	});

	it('senza orari, o con orari invertiti, non inventa una posizione', () => {
		expect(sunProgress(undefined, set, Date.now())).toBeNull();
		expect(sunProgress(set, rise, Date.now())).toBeNull();
	});
});

describe('dayLength', () => {
	it('scrive ore e minuti di luce', () => {
		expect(dayLength('2026-11-29T07:41:00', '2026-11-29T16:43:00')).toBe('9 h 2 min');
	});

	it('senza orari tace', () => {
		expect(dayLength(undefined, undefined)).toBeNull();
	});
});

describe('formatMoonTime', () => {
	it('accetta un ISO e lo scrive in ora locale', () => {
		expect(formatMoonTime('2026-11-29T13:58:00')).toBe('13:58');
	});

	it('ricade sui caratteri quando la stringa non è una data', () => {
		expect(formatMoonTime('7:42 pm')).toBe('07:42');
	});

	it('senza valore restituisce null', () => {
		expect(formatMoonTime(undefined)).toBeNull();
	});
});

describe('isWaxing', () => {
	it('riconosce la metà calante in italiano e in inglese', () => {
		expect(isWaxing('Gibbosa calante')).toBe(false);
		expect(isWaxing('Waning Crescent')).toBe(false);
		expect(isWaxing('Primo quarto')).toBe(true);
	});
});

describe('litPath', () => {
	it('luna piena: il terminatore è un semicerchio pieno dal lato in ombra', () => {
		expect(litPath(1, 12, 12, 9)).toBe('M 12 3 A 9 9 0 0 1 12 21 A 9 9 0 0 1 12 3 Z');
	});

	it('primo quarto: il terminatore è una retta', () => {
		expect(litPath(0.5, 12, 12, 9)).toContain('A 0 9');
	});
});

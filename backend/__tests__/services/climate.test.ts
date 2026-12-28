import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';

const store = new Map<string, any>();
jest.mock('../../services/aiStore', () => ({
	getCached: jest.fn(async (k: string) => (store.has(k) ? { payload: store.get(k), expiresAt: null } : null)),
	setCached: jest.fn(async (k: string, v: any) => void store.set(k, v)),
}));

import { fetchHistoricalDays, fetchSameDayAcrossYears, getClimateNormal, isRealDate, searchPlace } from '../../services/climate';
import { runHistory, runSameDay } from '../../services/weatherChat';

const mock = new MockAdapter(axios);
const ARCHIVE = /archive-api/;

/** Una riga per giorno richiesto: massima 10, minima 2, pioggia un giorno su due. */
function archive() {
	mock.onGet(ARCHIVE).reply(config => {
		const time: string[] = [];
		for (let t = Date.parse(config.params.start_date); t <= Date.parse(config.params.end_date); t += 86_400_000) {
			time.push(new Date(t).toISOString().slice(0, 10));
		}
		return [200, { daily: {
			time,
			weather_code: time.map(() => 61),
			temperature_2m_max: time.map(() => 10),
			temperature_2m_min: time.map(() => 2),
			precipitation_sum: time.map((_, i) => (i % 2 ? 5 : 0)),
			sunshine_duration: time.map(() => 7200),
		} }];
	});
}

beforeEach(() => { mock.reset(); store.clear(); });

it('riconosce solo date esistenti', () => {
	expect(isRealDate('1985-12-28')).toBe(true);
	expect(isRealDate('2023-02-30')).toBe(false);
	expect(isRealDate('28-12-1985')).toBe(false);
});

it('28 dicembre 1985: una riga leggibile', async () => {
	archive();
	expect(await fetchHistoricalDays(44.06, 12.57, '1985-12-28', '1985-12-28')).toEqual([
		{ date: '1985-12-28', temp_max: 10, temp_min: 2, precipitation_mm: 0, snowfall_cm: null,
		  wind_max_kmh: null, gust_max_kmh: null, sunshine_hours: 2, condition: 'pioggia' },
	]);
});

it('i giorni non ancora in archivio non diventano righe vuote', async () => {
	mock.onGet(ARCHIVE).reply(200, { daily: { time: ['2026-12-27'], temperature_2m_max: [null], temperature_2m_min: [null] } });
	expect(await fetchHistoricalDays(44, 12, '2026-12-27', '2026-12-27')).toEqual([]);
});

it('media 1991-2020: trent\'anni, undici giorni l\'uno, poi dalla cache', async () => {
	archive();
	const normal = await getClimateNormal(44.06, 12.57, '12-28');
	expect(normal).toMatchObject({ period: '1991-2020', years: 30, temp_max: 10, temp_min: 2, wet_days_percent: 45 });
	expect(mock.history.get).toHaveLength(30);
	expect(mock.history.get![0]!.params).toMatchObject({ start_date: '1991-12-23', end_date: '1992-01-02' });
	await getClimateNormal(44.06, 12.57, '12-28');
	expect(mock.history.get).toHaveLength(30);
});

it('archivio giù: null dopo il primo gruppo, e niente in cache', async () => {
	mock.onGet(ARCHIVE).networkError();
	expect(await getClimateNormal(44, 12, '12-28')).toBeNull();
	expect(mock.history.get).toHaveLength(5);
	expect(store.size).toBe(0);
});

it('29 febbraio: gli anni non bisestili si saltano', async () => {
	archive();
	const rows = await fetchSameDayAcrossYears(44, 12, '02-29', 2019, 2021);
	expect(rows.map(r => r.days.length)).toEqual([0, 1, 0]);
});

it('geocodifica', async () => {
	mock.onGet(/geocoding-api/).reply(200, { results: [{ name: 'Rimini', admin1: 'Emilia-Romagna', country: 'Italia', latitude: 44.06, longitude: 12.57 }] });
	expect(await searchPlace('Rimini')).toEqual([{ name: 'Rimini', region: 'Emilia-Romagna', country: 'Italia', lat: 44.06, lon: 12.57 }]);
});

describe('limiti degli strumenti', () => {
	const at = { lat: 44, lon: 12 };
	it.each([
		['1939-12-31', '1939-12-31', /1940/],
		['2020-02-30', '2020-02-30', /inesistente/],
		['2020-01-10', '2020-01-01', /prima/],
		['2020-01-01', '2020-03-01', /31 giorni/],
		['2999-01-01', '2999-01-01', /passati/],
	])('storico %s - %s', async (data_inizio, data_fine, message) => {
		await expect(runHistory({ ...at, data_inizio, data_fine })).rejects.toThrow(message);
		expect(mock.history.get).toHaveLength(0);
	});
	it('al massimo 40 anni', async () => {
		archive();
		await expect(runSameDay({ ...at, mese_giorno: '12-25', dal_anno: 1950, al_anno: 2020 })).rejects.toThrow(/40 anni/);
	});
});

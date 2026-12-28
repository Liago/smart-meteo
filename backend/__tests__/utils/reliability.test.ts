import {
	buildPeriods,
	likelihoodTerm,
	localIso,
	periodConfidence,
	toLocal,
} from '../../utils/reliability';

const hour = (time: string, extra: object = {}): any => ({
	time,
	temp: 10,
	precipitation_prob: 0,
	condition_code: 'clear',
	condition_text: null,
	...extra,
});

/** 72 ore dalla mezzanotte del 28 dicembre. */
const hours = (extra: (i: number) => object = () => ({})) =>
	Array.from({ length: 72 }, (_, i) =>
		hour(new Date(Date.UTC(2026, 11, 28, i)).toISOString().slice(0, 16), extra(i))
	);

describe('scala WMO', () => {
	it.each([
		[100, 'praticamente certo'],
		[90, 'molto probabile'],
		[89, 'probabile'],
		[70, 'probabile'],
		[55, 'più probabile che no'],
		[50, 'una possibilità su due'],
		[30, 'possibile, ma meno probabile che no'],
		[10, 'poco probabile'],
		[1, 'molto poco probabile'],
		[0, 'praticamente escluso'],
	])('%i%% -> %s', (p, term) => expect(likelihoodTerm(p)).toBe(term));
});

describe('fasce delle prossime 48 ore', () => {
	it('parte da adesso, copre 48 ore e nomina le notti senza ambiguità', () => {
		const periods = buildPeriods(hours(), '2026-12-28T13:20', 'high');
		expect(periods.map(p => p.label)).toEqual([
			'Oggi, pomeriggio',
			'Stasera',
			'Notte fra oggi e domani',
			'Domani, mattina',
			'Domani, pomeriggio',
			'Domani, sera',
			'Notte fra domani e dopodomani',
			'Dopodomani, mattina',
		]);
		expect(periods[0]!.from).toBe('2026-12-28T13:00');
	});

	it('scarta le ore di ieri e una fascia di una sola ora', () => {
		const list = [hour('2026-12-27T20:00', { temp: 99 }), ...hours()];
		const periods = buildPeriods(list, '2026-12-28T17:05', 'high');
		expect(periods[0]!.label).toBe('Stasera');
		expect(Math.max(...periods.map(p => p.temp_max))).toBe(10);
	});

	it('probabilità e vento al massimo, millimetri sommati, vento in km/h', () => {
		const list = hours(i => ({ precipitation_prob: i === 14 ? 80 : 10, precipitation_mm: 0.5, wind_speed: 10 }));
		const p = buildPeriods(list, '2026-12-28T12:00', 'high')[0]!;
		expect(p).toMatchObject({
			precipitation_prob: 80,
			precipitation_term: 'probabile',
			precipitation_mm: 3,
			wind_kmh: 36,
		});
	});

	it('traduce i codici WMO e ignora i dati assenti', () => {
		const p = buildPeriods(hours(() => ({ condition_code: '61', precipitation_prob: null })), '2026-12-28T12:00', null)[0]!;
		expect(p.conditions).toEqual(['pioggia']);
		expect(p.precipitation_prob).toBeNull();
		expect(p.precipitation_term).toBeNull();
	});
});

describe('fiducia', () => {
	const base = { leadHours: 3, tempBand: 1, precipitationProb: 5, stormIndex: 0, consensus: 'high' as const };

	it('alta senza dubbi, e senza motivi', () => {
		expect(periodConfidence(base)).toEqual({ level: 'alta', reasons: [] });
	});
	it('pioggia in bilico -> media; quasi certa -> alta', () => {
		expect(periodConfidence({ ...base, precipitationProb: 50 }).level).toBe('media');
		expect(periodConfidence({ ...base, precipitationProb: 90 }).level).toBe('alta');
	});
	it('una banda molto larga basta per bassa', () => {
		expect(periodConfidence({ ...base, tempBand: 7 }).level).toBe('bassa');
	});
	it("il disaccordo medio pesa solo dal secondo giorno", () => {
		expect(periodConfidence({ ...base, consensus: 'medium' }).level).toBe('alta');
		expect(periodConfidence({ ...base, consensus: 'medium', leadHours: 30 }).level).toBe('media');
	});
});

it('ora locale della località, e testo illeggibile lasciato com\'è', () => {
	expect(localIso(new Date('2026-12-28T23:30:00Z'), 3600)).toBe('2026-12-29T00:30');
	expect(toLocal('2026-12-28T10:00:00+01:00', 3600)).toBe('2026-12-28T10:00');
	expect(toLocal('boh', 3600)).toBe('boh');
});

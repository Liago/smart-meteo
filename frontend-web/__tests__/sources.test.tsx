import { render, screen, within } from '@testing-library/react';
import SourcesPage from '@/app/sources/page';
import type { AccuracyResponse, SourcesResponse } from '@/lib/types';

jest.mock('framer-motion');

// La navigazione legge la sessione Supabase; qui interessa la tabella.
jest.mock('../components/AuthButton', () => ({
	__esModule: true,
	default: () => <a href="/login">Accedi</a>,
}));

const sources: SourcesResponse = {
	sources: [
		{ id: 'open-meteo:icon_d2', name: 'ICON-D2', weight: 1.2, active: true, description: 'DWD', lastError: null, lastResponseMs: 180 },
		{ id: 'tomorrow.io', name: 'Tomorrow.io', weight: 1.2, active: true, description: 'Servizio', lastError: null, lastResponseMs: 410 },
		{ id: 'meteostat', name: 'Meteostat', weight: 0, active: true, description: 'Osservazioni', lastError: null, lastResponseMs: 160 },
	],
};

const accuracy: AccuracyResponse = {
	window_days: 30,
	min_samples_for_weight: 20,
	observation_lag_days: 5,
	metric_note: '',
	sources: [
		{ source_id: 'open-meteo:icon_d2', metric: 'temperature', mae: 0.8, sample_count: 120, window_days: 30, observation_source: 'era5', last_computed_at: null, weight_multiplier: 0.5556, affects_weight: true },
		{ source_id: 'tomorrow.io', metric: 'temperature', mae: 1.4, sample_count: 7, window_days: 30, observation_source: 'era5', last_computed_at: null, weight_multiplier: 1, affects_weight: false },
	],
};

let mockAccuracy: { data?: AccuracyResponse; error?: Error } = { data: accuracy };

jest.mock('../lib/hooks', () => ({
	useSources: () => ({ data: sources, error: undefined, mutate: jest.fn() }),
	useAccuracy: () => mockAccuracy,
}));

function riga(nome: string) {
	return screen.getByRole('rowheader', { name: new RegExp(nome) }).closest('tr') as HTMLElement;
}

describe('gestione fonti', () => {
	beforeEach(() => {
		mockAccuracy = { data: accuracy };
	});

	it('mostra l errore medio sulle osservazioni e quanti confronti lo reggono', () => {
		render(<SourcesPage />);
		expect(within(riga('ICON-D2')).getByText('0,8°')).toBeInTheDocument();
		expect(within(riga('ICON-D2')).getByText('120 confronti')).toBeInTheDocument();
	});

	it('sotto la soglia di campioni dichiara che il dato non pesa ancora', () => {
		render(<SourcesPage />);
		expect(within(riga('Tomorrow.io')).getByText('7 di 20 confronti: non pesa ancora')).toBeInTheDocument();
	});

	it('il peso effettivo è quello statico per il moltiplicatore dell accuratezza', () => {
		render(<SourcesPage />);
		// 1,2 × 0,5556 = 0,67
		expect(within(riga('ICON-D2')).getByText('0,67')).toBeInTheDocument();
		// Sotto soglia il moltiplicatore è 1: resta il peso statico.
		expect(within(riga('Tomorrow.io')).getByText('1,2')).toBeInTheDocument();
	});

	it('riassume la forbice dell errore fra le fonti', () => {
		render(<SourcesPage />);
		expect(screen.getByText(/0,8° – 1,4°/)).toBeInTheDocument();
	});

	it('senza il dato di accuratezza la tabella resta usabile', () => {
		mockAccuracy = { error: new Error('boom') };
		render(<SourcesPage />);
		expect(screen.getByText('Non disponibile in questo momento')).toBeInTheDocument();
		expect(screen.getAllByRole('switch')).toHaveLength(3);
	});

	it('gli interruttori sono veri interruttori, con il nome della fonte', () => {
		render(<SourcesPage />);
		expect(screen.getByRole('switch', { name: 'Disattiva ICON-D2' })).toHaveAttribute('aria-checked', 'true');
	});
});

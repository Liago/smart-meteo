import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WeatherChat from '../components/claude/WeatherChat';
import { ApiError } from '../lib/api';
import { chatWindow, claudeErrorMessage, periodNumbers, periodReasons } from '../lib/claude';
import { useWeatherChat } from '../lib/useWeatherChat';
import type { BriefingPeriod, ChatTurn } from '../lib/types';

type Session = { access_token: string; user: { id: string } } | null;
let session: Session = null;
let notify: (event: string, session: Session) => void = () => {};

jest.mock('../lib/supabase/client', () => {
	const client = {
		auth: {
			getSession: async () => ({ data: { session } }),
			onAuthStateChange: (cb: typeof notify) => {
				notify = cb;
				cb('INITIAL_SESSION', session);
				return { data: { subscription: { unsubscribe: () => {} } } };
			},
		},
	};
	return { createClient: () => client };
});

const mockFetch = jest.fn();
global.fetch = mockFetch;
// jsdom non ha AbortSignal.timeout.
AbortSignal.timeout ??= () => new AbortController().signal;

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const PLACE = { lat: 44.06, lon: 12.57, name: 'Rimini' };

function Harness() {
	return <WeatherChat chat={useWeatherChat()} place={PLACE} />;
}

const accedi = (id = 'u1'): Session => ({ access_token: `token-${id}`, user: { id } });

beforeEach(() => {
	mockFetch.mockReset();
	session = accedi();
});

describe('funzioni pure', () => {
	it('la finestra tiene gli ultimi messaggi e comincia da una domanda', () => {
		const turns: ChatTurn[] = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', text: String(i) }));
		// Un errore lascia due domande di fila: la parità si sposta.
		const shifted: ChatTurn[] = [...turns, { role: 'user', text: 'ultima' }];
		for (const list of [turns, shifted]) {
			const window = chatWindow(list);
			expect(window.length).toBeLessThanOrEqual(11);
			expect(window[0].role).toBe('user');
			expect(window.at(-1)).toEqual(list.at(-1));
		}
	});

	it('traduce i codici del backend, senza mostrarne il messaggio', () => {
		expect(claudeErrorMessage(new ApiError('x', 429, 'daily_limit'))).toMatch(/limite di domande/);
		expect(claudeErrorMessage(new ApiError('Invalid or expired token', 401))).toMatch(/sessione è scaduta/);
		// Il timeout della piattaforma non passa dal nostro codice.
		expect(claudeErrorMessage(new ApiError('x', 504))).toMatch(/troppo tempo/);
		expect(claudeErrorMessage(new TypeError('Failed to fetch'))).toMatch(/non risponde/);
	});

	it('scrive i numeri della fascia solo quando ci sono', () => {
		const period: BriefingPeriod = {
			id: 'a', label: 'Oggi, sera', text: '', temp_min: 3.4, temp_max: 8.6,
			precipitation_prob: null, gust_kmh: 39, confidence: 'alta', reasons: [],
		};
		expect(periodNumbers(period)).toBe('3° / 9°');
		expect(periodNumbers({ ...period, precipitation_prob: 80, gust_kmh: 55 })).toBe('3° / 9° · pioggia 80% · raffiche 55 km/h');
		expect(periodReasons(period)).toBeNull();
		expect(periodReasons({ ...period, reasons: ['fonti discordi', 'temporali'] })).toBe('Fonti discordi; temporali.');
	});
});

// In ordine: il consenso, una volta dato, resta per tutta la visita.
describe('WeatherChat', () => {
	it('da ospite chiede l’accesso', () => {
		session = null;
		render(<Harness />);
		expect(screen.getByRole('link', { name: 'Accedi' })).toBeInTheDocument();
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
	});

	it('chiede il consenso prima di poter inviare', async () => {
		render(<Harness />);
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
		expect(screen.getByText(/inviati ad Anthropic/)).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Accetta e continua' }));
		expect(screen.getByRole('textbox')).toBeInTheDocument();
		expect(mockFetch).not.toHaveBeenCalled();
	});

	it('invia la domanda con il token e mostra la risposta', async () => {
		mockFetch.mockResolvedValueOnce(reply(200, { answer: 'Era sereno, 7 gradi.', remaining: 3 }));
		render(<Harness />);
		await userEvent.click(screen.getByRole('button', { name: /Nel 1985 oggi com'era il tempo a Rimini/ }));

		expect(await screen.findByText('Era sereno, 7 gradi.')).toBeInTheDocument();
		expect(screen.getByText('Domande rimaste oggi: 3')).toBeInTheDocument();

		const [url, init] = mockFetch.mock.calls[0];
		expect(url).toMatch(/\/api\/ai\/chat$/);
		expect(init.headers.get('Authorization')).toBe('Bearer token-u1');
		expect(JSON.parse(init.body)).toMatchObject({
			lat: 44.06, lon: 12.57, place: 'Rimini',
			messages: [{ role: 'user', text: expect.stringContaining('1985') }],
		});
	});

	it('dopo un errore riprova la stessa domanda senza ripeterla', async () => {
		mockFetch
			.mockResolvedValueOnce(reply(504, {}))
			.mockResolvedValueOnce(reply(200, { answer: 'Sì, fino alle 17.', remaining: 12 }));
		render(<Harness />);
		await userEvent.type(screen.getByRole('textbox'), 'Posso stendere?{Enter}');

		expect(await screen.findByRole('alert')).toHaveTextContent(/troppo tempo/);
		await userEvent.click(screen.getByRole('button', { name: 'Riprova' }));

		expect(await screen.findByText('Sì, fino alle 17.')).toBeInTheDocument();
		expect(screen.getAllByText('Posso stendere?')).toHaveLength(1);
		expect(JSON.parse(mockFetch.mock.calls[1][1].body).messages).toHaveLength(1);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('non invia una domanda troppo lunga', async () => {
		render(<Harness />);
		await userEvent.click(screen.getByRole('textbox'));
		await userEvent.paste('a'.repeat(501));
		expect(screen.getByRole('button', { name: 'Invia' })).toBeDisabled();
		expect(screen.getByText('501 caratteri su 500')).toBeInTheDocument();
	});

	it('chi accede dopo non vede la conversazione di prima', async () => {
		mockFetch.mockResolvedValueOnce(reply(200, { answer: 'Risposta di u1', remaining: 9 }));
		render(<Harness />);
		await userEvent.type(screen.getByRole('textbox'), 'Domanda di u1{Enter}');
		await screen.findByText('Risposta di u1');

		session = accedi('u2');
		act(() => notify('SIGNED_IN', session));
		await waitFor(() => expect(screen.queryByText('Risposta di u1')).not.toBeInTheDocument());
		expect(screen.queryByText('Domanda di u1')).not.toBeInTheDocument();
	});
});

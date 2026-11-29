import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WeekView, { dayName } from '@/components/WeekView';
import type { DailyForecast, HourlyForecast } from '@/lib/types';

jest.mock('framer-motion');

/**
 * La sezione «Settimana»: elenco dei giorni e dettaglio del giorno scelto.
 *
 * Dal revamp 2026-11 oggi è la prima riga, come su iOS; ieri non compare mai.
 * Il vecchio riquadro dei prossimi giorni era stato morso da `daily` che si
 * apre con IERI — le fonti ragionano in UTC — e uno `slice(1)` che contava
 * sulla posizione. Qui si sceglie per data, e i test lo tengono fermo.
 */

/** Orologio passato come prop: una suite che dipende dal giorno in cui gira non è una suite. */
const OGGI = new Date('2026-08-04T10:00:00');

function giorno(date: string, overrides: Partial<DailyForecast> = {}): DailyForecast {
  return {
    date,
    temp_max: 28,
    temp_min: 17,
    precipitation_prob: 20,
    condition_code: '0',
    condition_text: 'Sereno',
    ...overrides,
  };
}

function ore(date: string): HourlyForecast[] {
  return Array.from({ length: 24 }, (_, h) => ({
    time: `${date}T${String(h).padStart(2, '0')}:00`,
    temp: 18 + (h % 8),
    precipitation_prob: 10,
    condition_code: '0',
    condition_text: 'Sereno',
    wind_speed: 2 + h / 10,
    wind_gust: 5,
    uv_index: h === 13 ? 7 : 1,
  }));
}

/** Le righe dell'elenco: un pulsante per giorno, con lo stato «premuto». */
function righe() {
  const lista = screen.getByRole('region', { name: 'Prossimi giorni' });
  return within(lista).getAllByRole('button');
}

describe('settimana', () => {
  it('parte da oggi e scarta ieri quando il backend apre da ieri', () => {
    render(
      <WeekView
        now={OGGI}
        daily={[giorno('2026-08-03'), giorno('2026-08-04'), giorno('2026-08-05'), giorno('2026-08-06')]}
      />
    );

    expect(righe()).toHaveLength(3);
    expect(righe()[0]).toHaveTextContent(/^Oggi/);
  });

  it('si ferma a sette giorni senza tagliarne uno futuro per uno passato', () => {
    const otto = Array.from({ length: 9 }, (_, i) => giorno(`2026-08-${String(3 + i).padStart(2, '0')}`));
    render(<WeekView now={OGGI} daily={otto} />);

    // Da oggi (4) al 10: sette giorni.
    expect(righe()).toHaveLength(7);
    expect(righe()[6]).toHaveTextContent('10');
  });

  it('senza giorni da oggi in poi la sezione non compare', () => {
    const { container } = render(<WeekView now={OGGI} daily={[giorno('2026-08-02'), giorno('2026-08-03')]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('apre su oggi e cambia dettaglio cliccando un giorno', async () => {
    const user = userEvent.setup();
    render(
      <WeekView
        now={OGGI}
        daily={[giorno('2026-08-04'), giorno('2026-08-05', { temp_max: 31, precipitation_mm: 4.5 })]}
        hourly={[...ore('2026-08-04'), ...ore('2026-08-05')]}
      />
    );

    expect(righe()[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Oggi, /);

    await user.click(righe()[1]!);

    expect(righe()[1]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/5 agosto/);
    expect(screen.getByText('Max 31° · Min 17°')).toBeInTheDocument();
    expect(screen.getByText('4,5 mm')).toBeInTheDocument();
  });

  it('il vento del giorno è il massimo delle ore, in km/h', () => {
    render(<WeekView now={OGGI} daily={[giorno('2026-08-04')]} hourly={ore('2026-08-04')} />);
    // 2 + 23/10 = 4,3 m/s → 15 km/h; raffica 5 m/s → 18 km/h
    expect(screen.getByText('15 km/h, raffiche 18')).toBeInTheDocument();
  });

  it('«Ora per ora» apre il dettaglio orario sul giorno scelto', async () => {
    const user = userEvent.setup();
    const onOpenDetail = jest.fn();
    render(
      <WeekView now={OGGI} daily={[giorno('2026-08-04')]} hourly={ore('2026-08-04')} onOpenDetail={onOpenDetail} />
    );

    await user.click(screen.getByRole('button', { name: /Ora per ora/ }));
    expect(onOpenDetail).toHaveBeenCalledWith('2026-08-04');
  });
});

describe('dayName', () => {
  it('oggi si chiama Oggi, gli altri con il giorno abbreviato', () => {
    expect(dayName('2026-08-04', '2026-08-04')).toBe('Oggi');
    expect(dayName('2026-08-05', '2026-08-04')).toMatch(/^Mer/);
  });
});

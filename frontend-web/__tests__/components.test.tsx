import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TodayHero from '@/components/today/TodayHero';
import ConditionTiles, { pressureNote } from '@/components/today/ConditionTiles';
import ReliabilityCard from '@/components/today/ReliabilityCard';
import DayNarrative from '@/components/DayNarrative';
import SourcesIndicator from '@/components/SourcesIndicator';
import ErrorFallback from '@/components/ErrorFallback';
import SkeletonLoader from '@/components/SkeletonLoader';
import type { DailyForecast, ForecastCurrent, HourlyForecast } from '@/lib/types';

// Mock framer-motion to avoid animation issues in tests (see __mocks__/framer-motion.tsx)
jest.mock('framer-motion');

const mockForecastData: ForecastCurrent = {
  temperature: 22.5,
  feels_like: 21.0,
  humidity: 55,
  wind_speed: 4.2,
  wind_direction: 180,
  wind_direction_label: 'S',
  wind_gust: 7.5,
  precipitation_prob: 15,
  precipitation_intensity: 0,
  dew_point: 12.8,
  aqi: 2,
  pressure: 1013,
  condition: 'clear',
  condition_text: 'CLEAR',
  uv_index: 5,
  visibility: 10,
  cloud_cover: 20,
  air_quality: null,
};

const oggi: DailyForecast = {
  date: '2026-11-29',
  temp_max: 26.4,
  temp_min: 14.6,
  precipitation_prob: 40,
  condition_code: '61',
  condition_text: 'Pioggia',
  uv_index_max: 6,
  precipitation_mm: 6.2,
};

describe('TodayHero', () => {
  it('mostra la temperatura arrotondata con il grado', () => {
    render(<TodayHero current={mockForecastData} isDay />);
    expect(screen.getByText('23°')).toBeInTheDocument(); // Math.round(22.5) = 23
  });

  it('mostra la condizione in italiano', () => {
    render(<TodayHero current={mockForecastData} isDay />);
    expect(screen.getByText('Sereno')).toBeInTheDocument();
  });

  it('massima e minima vengono dal giorno di oggi, la percepita da adesso', () => {
    render(<TodayHero current={mockForecastData} today={oggi} isDay />);
    expect(screen.getByText('Max 26° · Min 15° · Percepita 21°')).toBeInTheDocument();
  });

  it('la riga su domani apre la settimana', async () => {
    const user = userEvent.setup();
    const onOpenWeek = jest.fn();
    render(<TodayHero current={mockForecastData} tomorrow="sereno, 12-20°." tomorrowCode="0" onOpenWeek={onOpenWeek} isDay />);
    await user.click(screen.getByRole('link', { name: /Domani/ }));
    expect(onOpenWeek).toHaveBeenCalled();
  });

  it('senza una frase su domani la riga non compare', () => {
    render(<TodayHero current={mockForecastData} isDay />);
    expect(screen.queryByRole('link', { name: /Domani/ })).not.toBeInTheDocument();
  });
});

describe('ConditionTiles', () => {
  it('scrive il vento in km/h, non in m/s', () => {
    render(<ConditionTiles current={mockForecastData} />);
    // 4,2 m/s = 15 km/h; raffica 7,5 m/s = 27 km/h
    expect(screen.getByRole('group', { name: /Vento 15 chilometri orari, raffiche fino a 27/ })).toBeInTheDocument();
    expect(screen.getByText('Raffiche fino a 27 · da sud')).toBeInTheDocument();
  });

  it('con i millimetri del giorno mostra il totale di oggi', () => {
    render(<ConditionTiles current={mockForecastData} today={oggi} />);
    expect(screen.getByText('Pioggia oggi')).toBeInTheDocument();
    expect(screen.getByText('6,2')).toBeInTheDocument();
    expect(screen.getByText('Probabilità fino al 40%')).toBeInTheDocument();
  });

  it('un riquadro apre il dettaglio orario sulla sua metrica', async () => {
    const user = userEvent.setup();
    const onOpenMetric = jest.fn();
    render(<ConditionTiles current={mockForecastData} onOpenMetric={onOpenMetric} />);
    await user.click(screen.getByRole('button', { name: /Umidità 55 per cento/ }));
    expect(onOpenMetric).toHaveBeenCalledWith('humidity');
  });

  it('senza indice di qualità dell aria il riquadro non compare', () => {
    render(<ConditionTiles current={{ ...mockForecastData, aqi: null }} />);
    expect(screen.queryByText('Qualità aria')).not.toBeInTheDocument();
  });

  it('la pressione ha un giudizio, non solo un numero', () => {
    expect(pressureNote(992)).toBe('Bassa: tempo instabile');
    expect(pressureNote(1013)).toBe('Nella norma');
    expect(pressureNote(1030)).toBe('Alta: tempo stabile');
  });
});

describe('ConditionTiles air quality', () => {
  const withAirQuality: ForecastCurrent = {
    ...mockForecastData,
    air_quality: {
      aqi_us_epa: 1,
      pm2_5: 7.8,
      pm10: 17.7,
      no2: 0.2,
      o3: 76.0,
      co: 111.0,
      so2: 0.4,
    },
  };

  it('labels the AQI value with the same wording as the iOS app', () => {
    render(<ConditionTiles current={withAirQuality} />);
    expect(screen.getByText('Moderata')).toBeInTheDocument(); // aqi: 2
  });

  it('without a detailed source the tile is not a button', () => {
    render(<ConditionTiles current={mockForecastData} />);
    expect(
      screen.queryByRole('button', { name: /Qualità dell'aria/ })
    ).not.toBeInTheDocument();
  });

  it('opens the detail with every pollutant and the generated description', async () => {
    const user = userEvent.setup();
    render(<ConditionTiles current={withAirQuality} />);
    await user.click(screen.getByRole('button', { name: /Qualità dell'aria/ }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Qualità buona. Tutti i valori nella norma.')).toBeInTheDocument();
    for (const label of ['PM2.5', 'PM10', 'NO₂', 'O₃', 'CO', 'SO₂']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('7.8')).toBeInTheDocument();
    expect(screen.getAllByText('µg/m³')).toHaveLength(6);
    // Il badge usa aqi_us_epa (1), non la media pesata aqi (2).
    expect(screen.getByText('Buona')).toBeInTheDocument();
  });

  it('closes the detail from the close button', async () => {
    const user = userEvent.setup();
    render(<ConditionTiles current={withAirQuality} />);
    await user.click(screen.getByRole('button', { name: /Qualità dell'aria/ }));
    await user.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ReliabilityCard', () => {
  it('dichiara l accordo e la forbice fra la fonte più fredda e la più calda', () => {
    render(
      <ReliabilityCard
        sourcesCount={9}
        confidence={{ score: 86, level: 'high', sources_count: 9, temperature: { spread: 0.6, min: 8.2, max: 10.1 }, precipitation_prob: null }}
      />
    );
    expect(screen.getByText('Le fonti concordano')).toBeInTheDocument();
    expect(screen.getByText('Indice di accordo 86 su 100 · 9 fonti')).toBeInTheDocument();
    expect(screen.getByText('Più fredda 8°')).toBeInTheDocument();
    expect(screen.getByText('Più calda 10°')).toBeInTheDocument();
  });

  it('senza indice resta il numero di fonti', () => {
    render(<ReliabilityCard sourcesCount={5} confidence={null} />);
    expect(screen.getByText('Previsione aggregata da 5 fonti')).toBeInTheDocument();
  });
});

describe('SourcesIndicator', () => {
  it('should render source badges', () => {
    render(<SourcesIndicator sources={['tomorrow.io', 'openweathermap']} />);
    expect(screen.getByText('Tomorrow.io')).toBeInTheDocument();
    expect(screen.getByText('OpenWeather')).toBeInTheDocument();
  });

  it('should render nothing for empty sources', () => {
    const { container } = render(<SourcesIndicator sources={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('ErrorFallback', () => {
  it('should display error message', () => {
    render(<ErrorFallback message="Connessione fallita" />);
    expect(screen.getByText('Connessione fallita')).toBeInTheDocument();
    expect(screen.getByText('Errore')).toBeInTheDocument();
  });

  it('should show retry button when onRetry is provided', () => {
    const onRetry = jest.fn();
    render(<ErrorFallback message="Errore" onRetry={onRetry} />);
    expect(screen.getByText('Riprova')).toBeInTheDocument();
  });

  it('should not show retry button when onRetry is not provided', () => {
    render(<ErrorFallback message="Errore" />);
    expect(screen.queryByText('Riprova')).not.toBeInTheDocument();
  });
});

describe('SkeletonLoader', () => {
  it('should render skeleton elements', () => {
    const { container } = render(<SkeletonLoader />);
    const skeletons = container.querySelectorAll('.skeleton');
    expect(skeletons.length).toBeGreaterThan(0);
  });
});

describe('DayNarrative', () => {
  const buildDay = (date: string, patch: Partial<HourlyForecast> = {}): HourlyForecast[] =>
    Array.from({ length: 24 }, (_, h) => ({
      time: `${date}T${String(h).padStart(2, '0')}:00`,
      temp: 20,
      precipitation_prob: 0,
      condition_code: '0',
      condition_text: 'CLEAR',
      ...patch,
    }));

  const daily: DailyForecast[] = ['2026-08-04', '2026-08-05'].map(date => ({
    date,
    temp_max: 28,
    temp_min: 18,
    precipitation_prob: 20,
    condition_code: '0',
    condition_text: null,
  }));

  const hourly = [...buildDay('2026-08-04'), ...buildDay('2026-08-05')];

  it('should render one row per part of the day', () => {
    render(<DayNarrative current={mockForecastData} hourly={hourly} daily={daily} />);
    expect(screen.getByText('Mattina')).toBeInTheDocument();
    expect(screen.getByText('Pomeriggio')).toBeInTheDocument();
    expect(screen.getByText('Sera')).toBeInTheDocument();
  });

  it('domani non sta più qui: è la riga sotto la temperatura', () => {
    render(<DayNarrative current={mockForecastData} hourly={hourly} daily={daily} />);
    expect(screen.queryByRole('heading', { name: 'Domani' })).not.toBeInTheDocument();
  });

  it('should render the advice block only when a rule fires', () => {
    render(<DayNarrative current={mockForecastData} hourly={hourly} daily={daily} />);
    expect(screen.queryByRole('heading', { name: 'Consigli' })).not.toBeInTheDocument();

    // 31° reali e 35° percepiti al 62% di umidità: la regola dell'afa scatta.
    const muggy = { ...mockForecastData, temperature: 31, feels_like: 35, humidity: 62 };
    render(<DayNarrative current={muggy} hourly={hourly} daily={daily} />);
    expect(screen.getByRole('heading', { name: 'Consigli' })).toBeInTheDocument();
    expect(
      screen.getByText('Umidità al 62%: la percepita supera la reale di 4°.')
    ).toBeInTheDocument();
  });

  it('should render nothing when the forecast has no hourly data', () => {
    const { container } = render(<DayNarrative current={mockForecastData} daily={daily} />);
    expect(container).toBeEmptyDOMElement();
  });
});

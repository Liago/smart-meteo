import useSWR from 'swr';
import { getAccuracy, getAiStatus, getBriefing, getForecast, getSources, getActiveAlerts } from './api';
import type { AccuracyResponse, Briefing, ForecastResponse, SourcesResponse, WeatherAlert } from './types';

export function useForecast(lat: number | null, lon: number | null) {
  return useSWR<ForecastResponse>(
    lat !== null && lon !== null ? ['forecast', lat, lon] : null,
    ([, lat, lon]: [string, number, number]) => getForecast(lat, lon),
    {
      refreshInterval: 300_000, // 5 min
      revalidateOnFocus: false,
      dedupingInterval: 60_000,
    }
  );
}

export function useSources() {
  return useSWR<SourcesResponse>(
    'sources',
    () => getSources(),
    {
      revalidateOnFocus: false,
    }
  );
}

export function useAlerts(lat: number | null, lon: number | null) {
  return useSWR<{ alerts: WeatherAlert[] }>(
    lat !== null && lon !== null ? ['alerts', lat, lon] : null,
    ([, lat, lon]: [string, number, number]) => getActiveAlerts(lat, lon),
    {
      refreshInterval: 180_000, // 3 min
      revalidateOnFocus: false,
      dedupingInterval: 60_000,
    }
  );
}

/**
 * Accuratezza delle fonti. Cambia una volta al giorno (la ricalcola il job
 * notturno), quindi niente aggiornamento periodico.
 */
export function useAccuracy() {
  return useSWR<AccuracyResponse>('accuracy', () => getAccuracy(), {
    revalidateOnFocus: false,
    dedupingInterval: 600_000,
  });
}

/** Se le funzioni di Claude sono attive. Un errore vale come «no». */
export function useAiEnabled(): boolean {
  const { data } = useSWR<{ enabled: boolean }>('ai-status', () => getAiStatus(), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    dedupingInterval: 600_000,
  });
  return data?.enabled ?? false;
}

/**
 * I testi di Claude per la località. Niente nuovi tentativi da soli dopo un
 * errore: ognuno può costare una generazione.
 */
export function useBriefing(enabled: boolean, lat: number | null, lon: number | null) {
  const { data, error, isLoading } = useSWR<Briefing>(
    enabled && lat !== null && lon !== null ? ['briefing', lat, lon] : null,
    ([, lat, lon]: [string, number, number]) => getBriefing(lat, lon),
    {
      refreshInterval: 1_800_000, // 30 min, come la cache della previsione
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
      dedupingInterval: 300_000,
    }
  );
  // Dopo un aggiornamento fallito il testo vecchio non si mostra: accanto a
  // una previsione nuova il racconto di ieri sembrerebbe quello di oggi.
  return { briefing: error ? undefined : data, isLoading };
}

import { fetchFromTomorrow } from '../connectors/tomorrow';
import { fetchFromOpenMeteo, fetchFromOpenMeteoModel, activeOpenMeteoModels, OPENMETEO_MODELS, SOLAR_AZIMUTH_DEG, SOLAR_TILT_DEG } from '../connectors/openmeteo';
import { fetchTemperatureBand } from '../connectors/openmeteoEnsemble';
import { fetchAirQuality } from '../connectors/openmeteoAirQuality';
import { fetchMarine } from '../connectors/openmeteoMarine';
import { fetchFromOpenWeather } from '../connectors/openweathermap';
import { fetchFromWeatherAPI } from '../connectors/weatherapi';
import { fetchFromAccuWeather } from '../connectors/accuweather';
import { fetchFromWWO } from '../connectors/worldweatheronline';
import { fetchFromWeatherstack } from '../connectors/weatherstack';
import { fetchFromMeteostat } from '../connectors/meteostat';
import { fetchFromWeatherKit, fetchFromWeatherKitWithAlerts } from '../connectors/weatherkit';
import { fetchFromWeatherAPIWithAlerts } from '../connectors/weatherapi';
import { fetchOWMAlerts } from '../connectors/openweathermap';
import { fetchMeteoAlarmAlerts } from '../connectors/meteoalarm';
import { UnifiedForecast, normalizeConditionWithCloudCover } from '../utils/formatter';
import { aggregatePrecipitationMm } from '../utils/precipitation';
import { aggregateSnowfallCm, buildSnowOutlook } from '../utils/snow';
import { stormIndex } from '../utils/storm';
import { buildGardenOutlook, gardenHoursFrom } from '../utils/garden';
import { buildSolarOutlook, solarHoursFrom } from '../utils/solar';
import { buildSkyOutlook, skyHoursFrom } from '../utils/sky';
import { buildSeaOutlook } from '../utils/sea';
import { buildActivities } from '../utils/activities';
import { aggregateWindDirection, aggregateWindGust } from '../utils/wind';
import { computeConsensus } from '../utils/consensus';
import { weightedMean, weightedVote } from '../utils/aggregate';
import { countIndependentSources, splitTwinWeights, splitTwinWeightsIn } from '../utils/twins';
import { WeatherConditionWeights, AirQualityDetail, WeatherAlert } from '../types';
import { sources } from '../routes/sources';
import { supabase } from '../services/supabase';
import { getAccuracyMap } from '../services/accuracy';
import { aggregateAlerts } from '../utils/alertGeo';

/**
 * Versione della forma della risposta salvata in `smart_forecasts.full_data`.
 *
 * Una riga di cache con una versione diversa viene ignorata e rigenerata:
 * senza questo, dopo un deploy che aggiunge campi i client continuerebbero a
 * ricevere la forma vecchia per tutta la durata della cache, a meno di
 * svuotare la tabella a mano.
 *
 * Va incrementata ogni volta che si aggiungono o rinominano campi della
 * risposta.
 *   1 → forma originale
 *   2 → aggiunge precipitation_mm su hourly e daily
 *   3 → aggiunge feels_like, wind_direction e wind_gust su hourly
 *   4 → aggiunge precipitation_intensity e confidence su current
 *   5 → daily e hourly passano dalla media semplice a quella pesata: i valori
 *       cambiano, quindi le righe in cache vanno rigenerate
 *   6 → i modelli Open-Meteo entrano come fonti distinte: sources_used cambia
 *       forma e i valori aggregati con essa
 *   7 → banda di incertezza (temp_p10/temp_p90) sugli slot orari
 *   8 → european_aqi su air_quality e blocco pollen
 *   9 → blocco snow (quota neve, manto, gelate), snowfall_cm su daily/hourly
 *       e soil_temperature sugli slot orari
 *  10 → indici convettivi (cape, lifted_index, storm_index, thunder_prob)
 *       sugli slot orari
 *  11 → utc_offset_seconds sulla risposta: gli slot orari sono in ora locale
 *       della località, e senza l'offset nessun consumatore può sapere quale
 *       di essi è "adesso"
 *  12 → blocco garden e campi agronomici (umidità e temperatura del suolo,
 *       evapotraspirazione, deficit di pressione di vapore) sugli slot orari
 *  13 → blocco solar e radiazione solare sugli slot orari
 *  14 → blocco sky e nuvolosità per quota sugli slot orari
 *  15 → blocco sea (onde e temperatura dell'acqua, solo sulle coste)
 *  16 → blocco activities ("buona giornata per…")
 *
 * Esportata perché i test la usino invece di ricopiarne il numero: una copia
 * scaduta farebbe fallire un test a ogni incremento, per un motivo che con la
 * modifica non c'entra niente.
 */
export const FORECAST_SCHEMA_VERSION = 16;

const SOURCE_WEIGHTS: WeatherConditionWeights = {
	'tomorrow.io': 1.2,
	'open-meteo': 1.1,
	'openweathermap': 1.0,
	'weatherapi': 1.0,
	'accuweather': 1.1,
	'worldweatheronline': 1.0,
	'weatherstack': 0, // Disabilitato: il piano free usa HTTP non cifrato (no HTTPS)
	// Meteostat fornisce OSSERVAZIONI, non previsioni: dalla Fase 6C non entra
	// più nell'aggregazione (le sue rilevazioni passate finivano nella media
	// della temperatura *attuale*, con ore di ritardo). Resta in uso come
	// verità osservata per la verifica dell'accuratezza, in
	// `services/observations.ts`.
	'meteostat': 0,
	'apple_weatherkit': 1.2,
	// I modelli Open-Meteo: i pesi vivono nel connettore, accanto alla
	// descrizione di ciascun modello.
	...Object.fromEntries(OPENMETEO_MODELS.map(m => [m.sourceId, m.weight])),
};

const SOURCE_FETCHERS: Record<string, (lat: number, lon: number) => Promise<UnifiedForecast | null>> = {
	'tomorrow.io': fetchFromTomorrow,
	'open-meteo': fetchFromOpenMeteo,
	'openweathermap': fetchFromOpenWeather,
	'weatherapi': fetchFromWeatherAPI,
	'accuweather': fetchFromAccuWeather,
	'worldweatheronline': fetchFromWWO,
	'weatherstack': fetchFromWeatherstack,
	'meteostat': fetchFromMeteostat,
	'apple_weatherkit': fetchFromWeatherKit,
	...Object.fromEntries(
		OPENMETEO_MODELS.map(m => [
			m.sourceId,
			(lat: number, lon: number) => fetchFromOpenMeteoModel(lat, lon, m),
		])
	),
};

/** Valore di una fonte con il suo peso; `source` serve a riconoscere le gemelle. */
type Weighted = { val: number; weight: number; source: string };
/** Voto di una fonte sulla condizione del cielo. */
type WeightedVoteItem = { code: string; weight: number; source: string };

interface AggregationData {
	temp: Weighted[];
	feels_like: Weighted[];
	humidity: Weighted[];
	wind_speed: Weighted[];
	wind_direction: Weighted[];
	wind_gust: Weighted[];
	precipitation_prob: Weighted[];
	precipitation_intensity: Weighted[];
	aqi: Weighted[];
	pressure: Weighted[];
	uv_index: Weighted[];
	visibility: Weighted[];
	cloud_cover: Weighted[];
	dew_point: Weighted[];
	conditions: WeightedVoteItem[];
}

/**
 * Calculate dew point from temperature (°C) and relative humidity (%).
 * Uses the Magnus formula approximation.
 */
function calculateDewPoint(temp: number, humidity: number): number {
	const a = 17.625;
	const b = 243.04;
	const alpha = Math.log(humidity / 100) + (a * temp) / (b + temp);
	return Number((b * alpha / (a - alpha)).toFixed(1));
}

/**
 * Convert wind direction in degrees to a compass label (N, NE, E, etc.)
 */
function degreesToCompass(deg: number): string {
	const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
	const index = Math.round(deg / 22.5) % 16;
	return directions[index] ?? 'N';
}

async function upsertLocation(lat: number, lon: number): Promise<string | null> {
	const { data, error } = await supabase.rpc('upsert_location', {
		p_name: null,
		p_latitude: lat,
		p_longitude: lon
	});

	if (error) {
		console.error('Error upserting location:', error);
		return null;
	}
	return data as string;
}

export async function getSmartForecast(lat: number, lon: number): Promise<any> {
	console.log(`Starting Smart Engine for ${lat}, ${lon}...`);

	// 1. Resolve Location ID
	const locationId = await upsertLocation(lat, lon);

	// 2. Check Cache (Smart Forecasts)
	if (locationId) {
		const { data: cached, error } = await supabase
			.from('smart_forecasts')
			.select('*')
			.eq('location_id', locationId)
			.gt('generated_at', new Date(Date.now() - 30 * 60 * 1000).toISOString()) // 30 mins cache
			.order('generated_at', { ascending: false })
			.limit(1)
			.single();

		if (cached && !error) {
			// If full_data is available, return the complete cached result
			if (cached.full_data && cached.full_data.schema_version === FORECAST_SCHEMA_VERSION) {
				console.log('Cache HIT: returning full smart forecast from DB (with fresh alerts check)');

				// Bypass cache per allerte: fetch allerte fresche da tutte le fonti
				try {
					const freshAlertSources = await Promise.allSettled([
						fetchFromWeatherKitWithAlerts(lat, lon).then(r => r?.alerts.map(a => ({ ...a, providerSource: a.providerSource || 'weatherkit' })) || []),
						fetchFromWeatherAPIWithAlerts(lat, lon).then(r => r?.alerts || []),
						fetchOWMAlerts(lat, lon),
						// MeteoAlarm/EUMETNET: in Italia è il feed della protezione
						// civile, cioè la fonte che conta davvero. Restava fuori di
						// qui pur essendo già nel poller delle push e in
						// /api/alerts/active, quindi in una giornata in cui l'unico
						// bollettino è il suo — il caso normale — la risposta del
						// forecast usciva senza allerte e i client dipendevano dalla
						// loro seconda chiamata.
						fetchMeteoAlarmAlerts(lat, lon),
					]);

					const freshAlertsRaw: WeatherAlert[] = [];
					for (const result of freshAlertSources) {
						if (result.status === 'fulfilled') freshAlertsRaw.push(...result.value);
					}

					// Filtro geografico + deduplica: i provider restituiscono anche allerte
					// nazionali che non riguardano questa posizione.
					const freshAlerts = aggregateAlerts(freshAlertsRaw, lat, lon);
					console.log(`[AlertPipeline] Cache bypass alerts check: raw=${freshAlertsRaw.length} rilevanti=${freshAlerts.length} from ${[...new Set(freshAlertsRaw.map(a => a.providerSource))].join(',') || 'none'}`);

					cached.full_data.alerts = freshAlerts;
				} catch (alertErr: any) {
					console.warn('[AlertPipeline] Failed to fetch fresh alerts on cache hit:', alertErr.message);
				}

				delete cached.full_data.schema_version;
				return cached.full_data;
			}
			// Cache inutilizzabile: manca full_data, oppure è stata scritta con una
			// forma di risposta precedente (es. prima di precipitation_mm). In
			// entrambi i casi si rigenera, così un cambio di schema non richiede di
			// svuotare la tabella a mano dopo il deploy.
			console.log(
				cached.full_data
					? `Cache HIT but schema_version=${cached.full_data.schema_version ?? 'assente'} (atteso ${FORECAST_SCHEMA_VERSION}) — re-fetching`
					: 'Cache HIT but no full_data — re-fetching for complete response'
			);
		}
	}

	// Banda di incertezza e qualità dell'aria partono subito, in parallelo alle
	// fonti: sono arricchimenti e non devono allungare il percorso critico.
	const ensemblePromise = fetchTemperatureBand(lat, lon);
	const airQualityPromise = fetchAirQuality(lat, lon);
	// Il modello d'onda si auto-esclude nell'entroterra: non serve un test
	// sulla distanza dalla costa, la fonte stessa è il criterio.
	const marinePromise = fetchMarine(lat, lon);

	// 3. Fetch from External & Load Accuracies
	//
	// I modelli Open-Meteo *sostituiscono* la fonte `open-meteo`, non la
	// affiancano: `best_match` è una miscela degli stessi modelli, quindi
	// usarle insieme conterebbe due volte gli stessi dati e sovrapeserebbe
	// qualunque modello Open-Meteo scelga per quella località.
	const models = activeOpenMeteoModels();
	const modelSourceIds = new Set(models.map(m => m.sourceId));
	const enabledModelIds = new Set(OPENMETEO_MODELS.map(m => m.sourceId));

	const activeSources = sources.filter(s => {
		if ((SOURCE_WEIGHTS[s.id] ?? 1) <= 0 || !s.active) return false;
		if (s.id === 'open-meteo') return models.length === 0;
		if (enabledModelIds.has(s.id)) return modelSourceIds.has(s.id);
		return true;
	});
	const accuracyMapPromise = getAccuracyMap();

	// Raccoglie le allerte da tutte le fonti durante il fetch
	let allAlerts: WeatherAlert[] = [];

	const fetchPromises = activeSources.map(async s => {
		const start = Date.now();
		try {
			let result: UnifiedForecast | null = null;

			// Per WeatherKit, usa la variante con allerte
			if (s.id === 'apple_weatherkit') {
				const wkResult = await fetchFromWeatherKitWithAlerts(lat, lon);
				if (wkResult) {
					result = wkResult.forecast;
					if (wkResult.alerts.length > 0) {
						const tagged = wkResult.alerts.map(a => ({ ...a, providerSource: a.providerSource || 'weatherkit' }));
						allAlerts.push(...tagged);
					}
				}
			} else if (s.id === 'weatherapi') {
				// WeatherAPI: usa la variante con allerte
				const waResult = await fetchFromWeatherAPIWithAlerts(lat, lon);
				if (waResult) {
					result = waResult.forecast;
					if (waResult.alerts.length > 0) {
						allAlerts.push(...waResult.alerts);
					}
				}
			} else {
				const fetcher = SOURCE_FETCHERS[s.id];
				if (!fetcher) return null;
				result = await fetcher(lat, lon);
			}

			s.lastResponseMs = Date.now() - start;
			s.lastError = null;

			// AUDIT: Save to raw_forecasts
			if (result && locationId) {
				const { error: rawError } = await supabase.from('raw_forecasts').insert({
					source_id: s.id,
					location_id: locationId,
					latitude: lat,
					longitude: lon,
					fetched_at: new Date().toISOString(),
					temp: result.temp,
					feels_like: result.feels_like,
					humidity: result.humidity,
					wind_speed: result.wind_speed,
					wind_direction: result.wind_direction,
					condition_text: result.condition_text,
					condition_code: result.condition_code,
					precipitation_prob: result.precipitation_prob,
					raw_data: result.raw_data || {},
					response_ms: s.lastResponseMs
				});
				if (rawError) console.error('Error saving raw forecast:', rawError);
			}

			return result;
		} catch (err: any) {
			s.lastResponseMs = Date.now() - start;
			s.lastError = err.message || 'Unknown error';
			return null;
		}
	});

	const results = await Promise.allSettled(fetchPromises);

	const validForecasts = results
		.filter((r): r is PromiseFulfilledResult<UnifiedForecast> => r.status === 'fulfilled' && r.value !== null)
		.map(r => r.value);

	if (validForecasts.length === 0) {
		throw new Error('All weather sources failed to return data.');
	}

	console.log(`Received ${validForecasts.length} valid forecasts from: ${validForecasts.map(f => f.source).join(', ')}`);

	// 4. Aggregation Logic
	const collected: AggregationData = {
		temp: [],
		feels_like: [],
		humidity: [],
		wind_speed: [],
		wind_direction: [],
		wind_gust: [],
		precipitation_prob: [],
		precipitation_intensity: [],
		aqi: [],
		pressure: [],
		uv_index: [],
		visibility: [],
		cloud_cover: [],
		dew_point: [],
		conditions: []
	};

	const accuracyMap = await accuracyMapPromise;

	// Peso dinamico della fonte: base_weight * (1 / (1 + MAE)), dove il MAE è
	// l'errore medio rispetto alle temperature OSSERVATE sulla finestra
	// scorrevole (`services/accuracy.ts`). Le fonti con troppi pochi campioni
	// non compaiono nella mappa e restano al peso statico.
	// Estratto qui perché serve anche alle aggregazioni daily/hourly più sotto.
	const weightOf = (source: string) => {
		const baseWeight = SOURCE_WEIGHTS[source] || 1.0;
		const sourceAccuracy = accuracyMap[source];
		const mae = sourceAccuracy ? (sourceAccuracy['temperature'] || 0) : 0;
		return baseWeight * (1 / (1 + mae));
	};

	validForecasts.forEach(f => {
		const weight = weightOf(f.source);

		const pushValue = (key: keyof Omit<AggregationData, 'conditions'>, val: number | null | undefined) => {
			if (val !== null && val !== undefined) {
				collected[key].push({ val, weight, source: f.source });
			}
		};
		pushValue('temp', f.temp);
		pushValue('feels_like', f.feels_like);
		pushValue('humidity', f.humidity);
		pushValue('wind_speed', f.wind_speed);
		pushValue('wind_direction', f.wind_direction);
		pushValue('wind_gust', f.wind_gust);
		pushValue('precipitation_prob', f.precipitation_prob);
		pushValue('precipitation_intensity', f.precipitation_intensity);
		pushValue('aqi', f.aqi);
		pushValue('pressure', f.pressure);
		pushValue('uv_index', f.uv_index);
		pushValue('visibility', f.visibility);
		pushValue('cloud_cover', f.cloud_cover);
		pushValue('dew_point', f.dew_point);

		const code = f.condition_code || 'unknown';
		collected.conditions.push({ code, weight, source: f.source });
	});

	// Le fonti che ridistribuiscono lo stesso dato si dividono il peso, grandezza
	// per grandezza: vedi `utils/twins.ts`.
	const aggregation = splitTwinWeightsIn(collected);

	const avg = weightedMean;

	// Mappa codice → peso accumulato: a parità di peso l'ordine delle chiavi
	// decide, e deve restare quello di sempre.
	const conditionWeights: Record<string, number> = {};
	for (const { code, weight } of aggregation.conditions) {
		conditionWeights[code] = (conditionWeights[code] ?? 0) + weight;
	}
	let bestCondition = weightedVote(
		Object.entries(conditionWeights).map(([code, weight]) => ({ code, weight }))
	);

	const aggCloudCover = avg(aggregation.cloud_cover);
	const rawBestCondition = bestCondition; // Preserve WMO code before normalization
	bestCondition = normalizeConditionWithCloudCover(bestCondition, aggCloudCover);

	// 5. Daily & Hourly Aggregation
	const dailyMap = new Map<string, any>();
	validForecasts.forEach(f => {
		if (f.daily && Array.isArray(f.daily)) {
			// Ogni valore porta il peso della sua fonte: prima solo i millimetri
			// lo facevano, e le temperature giornaliere finivano in una media
			// aritmetica che ignorava SOURCE_WEIGHTS.
			const sourceWeight = weightOf(f.source);
			f.daily.forEach(d => {
				if (!dailyMap.has(d.date)) {
					dailyMap.set(d.date, { temp_max: [], temp_min: [], precip_prob: [], codes: [], uv_index_max: [], precip_mm: [], snowfall_cm: [] });
				}
				const entry = dailyMap.get(d.date)!;
				if (d.temp_max !== null) entry.temp_max.push({ val: d.temp_max, weight: sourceWeight, source: f.source });
				if (d.temp_min !== null) entry.temp_min.push({ val: d.temp_min, weight: sourceWeight, source: f.source });
				if (d.precipitation_prob !== null) entry.precip_prob.push({ val: d.precipitation_prob, weight: sourceWeight, source: f.source });
				if (d.uv_index_max != null) entry.uv_index_max.push({ val: d.uv_index_max, weight: sourceWeight, source: f.source });
				if (d.precipitation_mm != null) entry.precip_mm.push({ val: d.precipitation_mm, weight: sourceWeight, source: f.source });
				if (d.snowfall_cm != null) entry.snowfall_cm.push({ val: d.snowfall_cm, weight: sourceWeight, source: f.source });
				entry.codes.push({ code: d.condition_code, weight: sourceWeight, source: f.source });
			});
		}
	});

	const aggregatedDaily = Array.from(dailyMap.keys()).sort().slice(0, 7).map(date => {
		const data = splitTwinWeightsIn(dailyMap.get(date)!);
		const bestCode = weightedVote(data.codes);

		// L'UV è un estremo: mediarlo fra fonti smorzerebbe il picco di cui
		// l'utente va avvisato.
		const uvMax = data.uv_index_max.length > 0 ? Math.max(...data.uv_index_max.map((u: Weighted) => u.val)) : undefined;
		return {
			date,
			temp_max: weightedMean(data.temp_max),
			temp_min: weightedMean(data.temp_min),
			precipitation_prob: weightedMean(data.precip_prob) || 0,
			condition_code: bestCode,
			condition_text: bestCode.toUpperCase(),
			...(uvMax !== undefined && { uv_index_max: uvMax }),
			...(data.precip_mm.length > 0 && { precipitation_mm: aggregatePrecipitationMm(data.precip_mm) }),
			...(data.snowfall_cm.length > 0 && { snowfall_cm: aggregateSnowfallCm(data.snowfall_cm) }),
		};
	});

	// 5b. Hourly Aggregation (merge from all sources by time slot)

	// Offset locale della località, preso dalla prima fonte che lo espone
	// (open-meteo lo restituisce con timezone:'auto').
	const tzOffsetMs = (validForecasts.find(f => f.utc_offset_seconds != null)?.utc_offset_seconds ?? 0) * 1000;

	/**
	 * Costruisce la chiave YYYY-MM-DDTHH:00 dello slot orario.
	 *
	 * Le fonti non sono omogenee: open-meteo, weatherapi e wwo restituiscono già
	 * l'ora locale, mentre tomorrow.io e weatherkit restituiscono UTC. Troncare
	 * la stringa a 13 caratteri, come si faceva prima, trattava un timestamp UTC
	 * come se fosse locale e spostava i loro dati di un'intera fascia oraria
	 * (−2h per l'Italia d'estate). Sulla temperatura la media lo assorbiva, sui
	 * millimetri produceva barre in ore sbagliate.
	 */
	const hourKeyOf = (rawTime: string): string => {
		const normalizedTime = rawTime.replace(' ', 'T');
		// Timestamp con fuso esplicito (…Z oppure …+02:00): va convertito in ora locale.
		if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(normalizedTime)) {
			const parsed = Date.parse(normalizedTime);
			if (!isNaN(parsed)) {
				return new Date(parsed + tzOffsetMs).toISOString().slice(0, 13) + ':00';
			}
		}
		// Timestamp già in ora locale (nessun fuso indicato): si usa così com'è.
		return normalizedTime.slice(0, 13) + ':00';
	};

	const hourlyMap = new Map<string, {
		temps: Weighted[];
		feels_like: Weighted[];
		probs: Weighted[];
		codes: WeightedVoteItem[];
		humidities: Weighted[];
		wind_speeds: Weighted[];
		uv_indices: Weighted[];
		precip_mm: Weighted[];
		wind_directions: Weighted[];
		wind_gusts: Weighted[];
		snowfall_cm: Weighted[];
		snow_depth_cm: Weighted[];
		freezing_levels: Weighted[];
		soil_temperatures: Weighted[];
		soil_temperatures_root: Weighted[];
		soil_moistures: Weighted[];
		evapotranspirations: Weighted[];
		vapour_deficits: Weighted[];
		irradiances: Weighted[];
		sunshines: Weighted[];
		clouds: Weighted[];
		clouds_low: Weighted[];
		clouds_mid: Weighted[];
		clouds_high: Weighted[];
		capes: Weighted[];
		lifted_indices: Weighted[];
		cins: Weighted[];
		thunder_probs: Weighted[];
	}>();
	validForecasts.forEach(f => {
		if (f.hourly && Array.isArray(f.hourly)) {
			const sourceWeight = weightOf(f.source);
			f.hourly.forEach(h => {
				const timeKey = hourKeyOf(h.time);
				if (!hourlyMap.has(timeKey)) {
					hourlyMap.set(timeKey, { temps: [], feels_like: [], probs: [], codes: [], humidities: [], wind_speeds: [], uv_indices: [], precip_mm: [], wind_directions: [], wind_gusts: [], snowfall_cm: [], snow_depth_cm: [], freezing_levels: [], soil_temperatures: [], soil_temperatures_root: [], soil_moistures: [], evapotranspirations: [], vapour_deficits: [], irradiances: [], sunshines: [], clouds: [], clouds_low: [], clouds_mid: [], clouds_high: [], capes: [], lifted_indices: [], cins: [], thunder_probs: [] });
				}
				const entry = hourlyMap.get(timeKey)!;
				if (h.temp != null) entry.temps.push({ val: h.temp, weight: sourceWeight, source: f.source });
				if (h.feels_like != null) entry.feels_like.push({ val: h.feels_like, weight: sourceWeight, source: f.source });
				if (h.precipitation_prob != null) entry.probs.push({ val: h.precipitation_prob, weight: sourceWeight, source: f.source });
				if (h.humidity != null) entry.humidities.push({ val: h.humidity, weight: sourceWeight, source: f.source });
				if (h.wind_speed != null) entry.wind_speeds.push({ val: h.wind_speed, weight: sourceWeight, source: f.source });
				if (h.uv_index != null) entry.uv_indices.push({ val: h.uv_index, weight: sourceWeight, source: f.source });
				// Direzione e raffica non sono medie: la prima è circolare, la
				// seconda va presa al massimo.
				if (h.wind_direction != null) entry.wind_directions.push({ val: h.wind_direction, weight: sourceWeight, source: f.source });
				if (h.wind_gust != null) entry.wind_gusts.push({ val: h.wind_gust, weight: sourceWeight, source: f.source });
				// NB: openweathermap non popola precipitation_mm sull'hourly perché i suoi
				// slot sono totali su 3 ore e non sono confrontabili con gli accumuli orari
				// delle altre fonti. Contribuisce solo alla somma giornaliera.
				if (h.precipitation_mm != null) entry.precip_mm.push({ val: h.precipitation_mm, weight: sourceWeight, source: f.source });
				// Neve: la portano solo i modelli Open-Meteo, le altre fonti non
				// espongono né il manto né la quota dello zero termico.
				if (h.snowfall_cm != null) entry.snowfall_cm.push({ val: h.snowfall_cm, weight: sourceWeight, source: f.source });
				if (h.snow_depth_cm != null) entry.snow_depth_cm.push({ val: h.snow_depth_cm, weight: sourceWeight, source: f.source });
				if (h.freezing_level != null) entry.freezing_levels.push({ val: h.freezing_level, weight: sourceWeight, source: f.source });
				if (h.soil_temperature != null) entry.soil_temperatures.push({ val: h.soil_temperature, weight: sourceWeight, source: f.source });
				// Dati agronomici: li porta solo Open-Meteo.
				if (h.soil_temperature_root != null) entry.soil_temperatures_root.push({ val: h.soil_temperature_root, weight: sourceWeight, source: f.source });
				if (h.soil_moisture != null) entry.soil_moistures.push({ val: h.soil_moisture, weight: sourceWeight, source: f.source });
				if (h.evapotranspiration != null) entry.evapotranspirations.push({ val: h.evapotranspiration, weight: sourceWeight, source: f.source });
				if (h.vapour_pressure_deficit != null) entry.vapour_deficits.push({ val: h.vapour_pressure_deficit, weight: sourceWeight, source: f.source });
				// Radiazione solare: la portano solo i modelli Open-Meteo.
				if (h.solar_irradiance != null) entry.irradiances.push({ val: h.solar_irradiance, weight: sourceWeight, source: f.source });
				if (h.sunshine_duration != null) entry.sunshines.push({ val: h.sunshine_duration, weight: sourceWeight, source: f.source });
				// Nuvolosità per quota: serve ai tramonti e al cielo notturno.
				if (h.cloud_cover != null) entry.clouds.push({ val: h.cloud_cover, weight: sourceWeight, source: f.source });
				if (h.cloud_cover_low != null) entry.clouds_low.push({ val: h.cloud_cover_low, weight: sourceWeight, source: f.source });
				if (h.cloud_cover_mid != null) entry.clouds_mid.push({ val: h.cloud_cover_mid, weight: sourceWeight, source: f.source });
				if (h.cloud_cover_high != null) entry.clouds_high.push({ val: h.cloud_cover_high, weight: sourceWeight, source: f.source });
				// Indici convettivi: li portano i modelli Open-Meteo, la
				// probabilità di tuono la sola WorldWeatherOnline.
				if (h.cape != null) entry.capes.push({ val: h.cape, weight: sourceWeight, source: f.source });
				if (h.lifted_index != null) entry.lifted_indices.push({ val: h.lifted_index, weight: sourceWeight, source: f.source });
				if (h.convective_inhibition != null) entry.cins.push({ val: h.convective_inhibition, weight: sourceWeight, source: f.source });
				if (h.thunder_prob != null) entry.thunder_probs.push({ val: h.thunder_prob, weight: sourceWeight, source: f.source });
				entry.codes.push({ code: h.condition_code, weight: sourceWeight, source: f.source });
			});
		}
	});

	const aggregatedHourly = Array.from(hourlyMap.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([time, slot]) => {
			const data = splitTwinWeightsIn(slot);
			const bestCode = weightedVote(data.codes);

			// L'indice temporali si calcola UNA volta sugli indici già mediati,
			// non mediando gli indici delle singole fonti: la funzione non è
			// lineare, e le due strade danno risultati diversi. Mediare prima
			// tiene il calcolo coerente con ogni altro campo aggregato, dove il
			// consenso fra le fonti viene prima della derivazione.
			const cape = weightedMean(data.capes);
			const liftedIndex = weightedMean(data.lifted_indices);
			const cin = weightedMean(data.cins);
			const storm = stormIndex({
				cape,
				lifted_index: liftedIndex,
				convective_inhibition: cin,
			});

			return {
				time,
				temp: weightedMean(data.temps) ?? 0,
				precipitation_prob: weightedMean(data.probs) ?? 0,
				condition_code: bestCode,
				condition_text: bestCode.toUpperCase(),
				...(data.feels_like.length > 0 && { feels_like: weightedMean(data.feels_like) }),
				...(data.humidities.length > 0 && { humidity: weightedMean(data.humidities) }),
				...(data.wind_speeds.length > 0 && { wind_speed: weightedMean(data.wind_speeds) }),
				...(data.wind_directions.length > 0 && { wind_direction: aggregateWindDirection(data.wind_directions) }),
				...(data.wind_gusts.length > 0 && { wind_gust: aggregateWindGust(data.wind_gusts) }),
				...(data.uv_indices.length > 0 && { uv_index: weightedMean(data.uv_indices) }),
				...(data.precip_mm.length > 0 && { precipitation_mm: aggregatePrecipitationMm(data.precip_mm) }),
				...(data.snowfall_cm.length > 0 && { snowfall_cm: aggregateSnowfallCm(data.snowfall_cm) }),
				// Manto e zero termico sono stati continui, non accumuli: media
				// pesata come per la temperatura.
				...(data.snow_depth_cm.length > 0 && { snow_depth_cm: weightedMean(data.snow_depth_cm) }),
				...(data.freezing_levels.length > 0 && { freezing_level: weightedMean(data.freezing_levels) }),
				...(data.soil_temperatures.length > 0 && { soil_temperature: weightedMean(data.soil_temperatures) }),
				...(data.soil_temperatures_root.length > 0 && { soil_temperature_root: weightedMean(data.soil_temperatures_root) }),
				// Queste tre vivono fra 0 e 1: con un solo decimale l'umidità
				// volumetrica passerebbe da 0.25 a 0.3, e da 0.06 a 0.1 — cioè
				// da «molto secco» ad «asciutto».
				...(data.soil_moistures.length > 0 && { soil_moisture: weightedMean(data.soil_moistures, 3) }),
				...(data.evapotranspirations.length > 0 && { evapotranspiration: weightedMean(data.evapotranspirations, 3) }),
				...(data.vapour_deficits.length > 0 && { vapour_pressure_deficit: weightedMean(data.vapour_deficits, 3) }),
				...(data.irradiances.length > 0 && { solar_irradiance: weightedMean(data.irradiances) }),
				...(data.sunshines.length > 0 && { sunshine_duration: weightedMean(data.sunshines) }),
				...(data.clouds.length > 0 && { cloud_cover: weightedMean(data.clouds) }),
				...(data.clouds_low.length > 0 && { cloud_cover_low: weightedMean(data.clouds_low) }),
				...(data.clouds_mid.length > 0 && { cloud_cover_mid: weightedMean(data.clouds_mid) }),
				...(data.clouds_high.length > 0 && { cloud_cover_high: weightedMean(data.clouds_high) }),
				...(cape != null && { cape }),
				...(liftedIndex != null && { lifted_index: liftedIndex }),
				...(storm != null && { storm_index: storm }),
				...(data.thunder_probs.length > 0 && { thunder_prob: weightedMean(data.thunder_probs) }),
			};
		});

	// Banda di incertezza sugli slot orari: le chiavi passano dallo stesso
	// `hourKeyOf` delle fonti, altrimenti un ensemble in ora locale e una fonte
	// in UTC finirebbero in fasce diverse.
	const ensemble = await ensemblePromise;
	if (ensemble) {
		const bandByHour = new Map(ensemble.bands.map(b => [hourKeyOf(b.time), b]));
		let applicate = 0;
		for (const slot of aggregatedHourly) {
			const band = bandByHour.get(slot.time);
			if (!band) continue;
			(slot as any).temp_p10 = band.p10;
			(slot as any).temp_p90 = band.p90;
			applicate++;
		}
		console.log(`[Ensemble] ${ensemble.model}: banda applicata a ${applicate}/${aggregatedHourly.length} slot`);
	}

	// Orto: umidità del suolo, evapotraspirazione, finestra di semina. A
	// differenza del riquadro neve non si omette quando è tutto tranquillo —
	// «non serve innaffiare» è la risposta che chi ha un orto cerca la sera.
	const garden = buildGardenOutlook(gardenHoursFrom(aggregatedHourly as any), hourKeyOf(new Date().toISOString()));

	// Mare: onde e temperatura dell'acqua. Le chiavi orarie del modello d'onda
	// arrivano con lo stesso `timezone:auto` delle previsioni, quindi passano
	// dallo stesso `hourKeyOf` del resto.
	const marine = await marinePromise;
	const sea = marine
		? buildSeaOutlook(
				marine.hours.map(h => ({ ...h, time: hourKeyOf(h.time) })),
				hourKeyOf(new Date().toISOString())
			)
		: null;

	// Cielo: tramonti e osservazione astronomica. Va calcolato DOPO il merge
	// dei dati lunari qui sotto, perché l'illuminazione della luna è uno dei
	// due ingredienti — quindi il blocco si compone più avanti, subito prima
	// della risposta.

	// Fotovoltaico. Il piano su cui la radiazione è calcolata lo dichiara il
	// connettore: senza, il numero non avrebbe significato e il blocco non si
	// produce affatto.
	const solarPlane = validForecasts.find(f => f.solar_plane != null)?.solar_plane ?? null;
	const solar = buildSolarOutlook(
		solarHoursFrom(aggregatedHourly as any),
		solarPlane,
		SOLAR_TILT_DEG,
		SOLAR_AZIMUTH_DEG,
		hourKeyOf(new Date().toISOString())
	);

	// Neve e gelate. La quota del punto di griglia la dichiara solo Open-Meteo:
	// senza di lei la quota neve resta un numero da bollettino, perché è il
	// confronto con l'altitudine della località a dire se nevica o piove.
	// I modelli non concordano sull'orografia della cella, quindi si media.
	const elevations = validForecasts
		.filter(f => f.elevation != null)
		.map(f => ({ val: f.elevation as number, weight: weightOf(f.source), source: f.source }));
	const elevation = elevations.length > 0 ? weightedMean(splitTwinWeights(elevations)) : null;

	// La finestra parte dall'ora corrente *locale*: le fonti portano anche slot
	// passati, e un manto di ieri non è quello di adesso.
	const currentHourKey = hourKeyOf(new Date().toISOString());
	const snow = buildSnowOutlook(elevation, aggregatedHourly, currentHourKey);
	if (snow) {
		console.log(
			`[Snow] quota ${elevation ?? '?'} m, quota neve ${snow.snow_line ?? '—'} m, fase ${snow.phase ?? 'nessuna precipitazione'}, gelate ${snow.frost.level}`
		);
	}

	// Prefer astronomy source with moonrise/moonset, then real moon_phase, then any
	const sourceWithAstronomy =
		validForecasts.find(f => f.astronomy && (f.astronomy.moonrise || f.astronomy.moonset)) ??
		validForecasts.find(f => f.astronomy && f.astronomy.moon_phase !== 'unknown' && f.astronomy.moon_phase !== '') ??
		validForecasts.find(f => f.astronomy);

	// Merge moon data from other sources if the primary doesn't have them
	if (sourceWithAstronomy?.astronomy) {
		if (!sourceWithAstronomy.astronomy.moonrise) {
			const moonSource = validForecasts.find(f => f.astronomy?.moonrise || f.astronomy?.moonset);
			if (moonSource?.astronomy) {
				if (moonSource.astronomy.moonrise) sourceWithAstronomy.astronomy.moonrise = moonSource.astronomy.moonrise;
				if (moonSource.astronomy.moonset) sourceWithAstronomy.astronomy.moonset = moonSource.astronomy.moonset;
			}
		}
		if (sourceWithAstronomy.astronomy.moon_illumination == null) {
			const illumSource = validForecasts.find(f => f.astronomy?.moon_illumination != null);
			if (illumSource?.astronomy?.moon_illumination != null) {
				sourceWithAstronomy.astronomy.moon_illumination = illumSource.astronomy.moon_illumination;
			}
		}
	}

	// Ora che i dati lunari sono stati riconciliati fra le fonti si può
	// comporre il riquadro cielo: senza l'illuminazione della luna l'indice di
	// osservazione astronomica sarebbe monco.
	const astronomy = sourceWithAstronomy?.astronomy;
	const sky = buildSkyOutlook({
		hours: skyHoursFrom(aggregatedHourly as any),
		sunrise: astronomy?.sunrise,
		sunset: astronomy?.sunset,
		moonIllumination: astronomy?.moon_illumination,
		fromTime: hourKeyOf(new Date().toISOString()),
	});

	// Qualità dell'aria: WeatherAPI porta l'indice EPA e gli inquinanti,
	// Open-Meteo l'indice europeo e i pollini. Si fondono invece di scegliere:
	// finché WeatherAPI era l'unica fonte, un suo errore lasciava la dashboard
	// senza AQI.
	const sourceWithAirQuality = validForecasts.find(f => f.air_quality);
	const openMeteoAir = await airQualityPromise;

	const mergedAirQuality: AirQualityDetail | null = (() => {
		const fromWeatherApi = sourceWithAirQuality?.air_quality;
		if (!fromWeatherApi && !openMeteoAir) return null;
		return {
			aqi_us_epa: fromWeatherApi?.aqi_us_epa ?? null,
			// Su ogni inquinante WeatherAPI ha la precedenza quando c'è: sono i
			// valori che l'utente vede da mesi e le due fonti non usano la
			// stessa unità per il monossido di carbonio.
			pm2_5: fromWeatherApi?.pm2_5 ?? openMeteoAir?.pm2_5 ?? null,
			pm10: fromWeatherApi?.pm10 ?? openMeteoAir?.pm10 ?? null,
			no2: fromWeatherApi?.no2 ?? openMeteoAir?.no2 ?? null,
			o3: fromWeatherApi?.o3 ?? openMeteoAir?.o3 ?? null,
			co: fromWeatherApi?.co ?? openMeteoAir?.co ?? null,
			so2: fromWeatherApi?.so2 ?? openMeteoAir?.so2 ?? null,
			...(openMeteoAir?.european_aqi != null && { european_aqi: openMeteoAir.european_aqi }),
		};
	})();

	const aggTemp = avg(aggregation.temp);
	const aggHumidity = avg(aggregation.humidity);
	// Media circolare: la media aritmetica di 350° e 10° darebbe sud invece di nord.
	const aggWindDir = aggregateWindDirection(aggregation.wind_direction);
	// Quanto le fonti sono d'accordo: è l'informazione che solo un aggregatore ha.
	const consensus = computeConsensus(
		aggregation.temp,
		aggregation.precipitation_prob,
		validForecasts.length,
		countIndependentSources(validForecasts.map(f => f.source))
	);

	// «Buona giornata per…»: si calcola qui perché ha bisogno della qualità
	// dell'aria già fusa fra le due fonti.
	const activities = buildActivities(
		aggregatedHourly as any,
		mergedAirQuality?.european_aqi,
		hourKeyOf(new Date().toISOString())
	);

	const result = {
		location: { lat, lon },
		generated_at: new Date().toISOString(),
		// Offset locale della località rispetto a UTC. Le chiavi di `hourly`
		// sono in ora locale: senza questo campo chi consuma la risposta non
		// può dire quale slot corrisponde a "adesso" — il poller delle regole
		// scartava ore future per le località a ovest di Greenwich.
		utc_offset_seconds: tzOffsetMs / 1000,
		sources_used: validForecasts.map(f => f.source),
		current: {
			temperature: aggTemp,
			feels_like: avg(aggregation.feels_like),
			humidity: aggHumidity,
			wind_speed: avg(aggregation.wind_speed),
			wind_direction: aggWindDir,
			wind_direction_label: aggWindDir !== null ? degreesToCompass(aggWindDir) : null,
			wind_gust: avg(aggregation.wind_gust),
			precipitation_prob: avg(aggregation.precipitation_prob) || 0,
			// mm/h che stanno cadendo adesso: stessa regola dei mm previsti
			// (gate sulla frazione bagnata), così una fonte isolata non inventa
			// pioggia in corso.
			precipitation_intensity: aggregatePrecipitationMm(aggregation.precipitation_intensity),
			dew_point: avg(aggregation.dew_point) ?? ((aggTemp !== null && aggHumidity !== null) ? calculateDewPoint(aggTemp, aggHumidity) : null),
			aqi: avg(aggregation.aqi),
			pressure: avg(aggregation.pressure),
			condition: bestCondition,
			condition_code: rawBestCondition,
			condition_text: bestCondition.toUpperCase(),
			uv_index: avg(aggregation.uv_index),
			visibility: avg(aggregation.visibility),
			cloud_cover: aggCloudCover,
			air_quality: mergedAirQuality,
		},
		confidence: consensus,
		// Pollini: solo dove il modello CAMS copre, cioè in Europa.
		...(openMeteoAir?.pollen && { pollen: openMeteoAir.pollen }),
		// Neve e gelate: presente solo quando c'è qualcosa da dire, altrimenti
		// sarebbe un riquadro vuoto per otto mesi l'anno.
		...(snow && { snow }),
		// Orto: presente ovunque Open-Meteo dia i dati agronomici.
		...(garden && { garden }),
		// «Buona giornata per…»: indici calcolati dai dati che già aggreghiamo,
		// non comprati da un'API a consumo.
		...(activities && { activities }),
		// Mare: presente solo dove il modello d'onda copre, cioè sulle coste.
		...(sea && { sea }),
		// Cielo: quanto sarà bello il tramonto e quanto si vedranno le stelle.
		...(sky && { sky }),
		// Fotovoltaico: resa specifica per giorno, in kWh per kWp installato.
		// La moltiplicazione per la taglia dell'impianto sta nel client, così
		// la risposta in cache resta la stessa per tutti.
		...(solar && { solar }),
		daily: aggregatedDaily,
		hourly: aggregatedHourly,
		astronomy: sourceWithAstronomy?.astronomy,
		// forecastNextHour: disponibile solo da WeatherKit (non aggregabile)
		...(validForecasts.find(f => f.forecastNextHour)?.forecastNextHour && {
			forecastNextHour: validForecasts.find(f => f.forecastNextHour)!.forecastNextHour,
		}),
		alerts: [] as WeatherAlert[], // verrà popolato dopo la deduplicazione
	};

	// 5c. Allerte dalle fonti che non passano dai connettori di previsione.
	//
	// WeatherKit e WeatherAPI consegnano le proprie allerte sulla stessa
	// risposta della previsione, quindi sono già in `allAlerts`. Queste due no:
	// OpenWeatherMap ha un endpoint a parte, e MeteoAlarm non è affatto una
	// fonte di previsione. Nessuna delle due blocca il forecast: un bollettino
	// che non risponde non deve far fallire il meteo.
	const extraAlertSources = await Promise.allSettled([
		fetchOWMAlerts(lat, lon),
		fetchMeteoAlarmAlerts(lat, lon),
	]);
	const extraNames = ['OWM', 'MeteoAlarm'];
	extraAlertSources.forEach((result, i) => {
		if (result.status === 'fulfilled') {
			allAlerts.push(...result.value);
		} else {
			console.warn(`[AlertPipeline] ${extraNames[i]} alerts fetch failed: ${result.reason?.message}`);
		}
	});

	// 5d. Filtro geografico + deduplicazione allerte multi-source
	result.alerts = aggregateAlerts(allAlerts, lat, lon);

	console.log(`[AlertPipeline] Multi-source alerts: total=${allAlerts.length} attive e rilevanti=${result.alerts.length} sources=${[...new Set(allAlerts.map(a => a.providerSource))].join(',')}`);

	// 6. Save Aggregated Result to DB
	if (locationId) {
		const { error: smartError } = await supabase.from('smart_forecasts').insert({
			location_id: locationId,
			latitude: lat,
			longitude: lon,
			generated_at: result.generated_at,
			temperature: result.current.temperature,
			feels_like: result.current.feels_like,
			humidity: result.current.humidity,
			wind_speed: result.current.wind_speed,
			precipitation_prob: result.current.precipitation_prob,
			condition: result.current.condition,
			condition_text: result.current.condition_text,
			sources_used: result.sources_used,
			sources_count: result.sources_used.length,
			confidence_score: consensus?.score ?? null,
			// Lo schema_version viaggia solo nella cache: viene rimosso prima di
			// restituire la risposta, così l'API non cambia forma.
			full_data: { ...result, schema_version: FORECAST_SCHEMA_VERSION }
		});
		if (smartError) console.error('Error saving smart forecast:', smartError);
	}

	// 8. Le allerte vengono solo restituite, non notificate.
	//    L'invio delle push è compito esclusivo del poller schedulato
	//    (netlify/functions/alert-poll.ts): è un writer unico, mentre questo
	//    percorso gira in parallelo su ogni richiesta di forecast e faceva
	//    partire una notifica per ogni invocazione concorrente.
	console.log(`[AlertPipeline] ${result.alerts.length} allerta/e rilevanti per ${lat},${lon} (solo risposta, nessuna push)`);

	return result;
}

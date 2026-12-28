export interface ForecastCurrent {
	temperature: number | null;
	feels_like: number | null;
	humidity: number | null;
	wind_speed: number | null;
	wind_direction: number | null;
	wind_direction_label: string | null;
	wind_gust: number | null;
	precipitation_prob: number;
	precipitation_intensity: number | null; // mm/h che stanno cadendo adesso
	dew_point: number | null;
	aqi: number | null;
	pressure: number | null;
	condition: string;
	condition_text: string;
	uv_index: number | null;
	visibility: number | null;
	cloud_cover: number | null;
	air_quality: AirQualityDetail | null;
}

export interface AirQualityDetail {
	aqi_us_epa: number | null;
	pm2_5: number | null;
	pm10: number | null;
	no2: number | null;
	o3: number | null;
	co: number | null;
	so2: number | null;
	/**
	 * Indice europeo (0-100+), da Open-Meteo. Scala diversa da quella EPA 1-6:
	 * convivono perché dicono cose diverse.
	 */
	european_aqi?: number | null;
}

/** Livello pollinico, secondo le soglie della singola specie. */
export type PollenLevel = 'none' | 'low' | 'moderate' | 'high' | 'very_high';

export interface PollenReading {
	species: string;
	label: string;
	/** Granuli/m³ nell'ora corrente. */
	value: number | null;
	/** Massimo previsto in giornata. */
	daily_max: number | null;
	level: PollenLevel;
	daily_level: PollenLevel;
}

export interface DailyForecast {
	date: string;
	temp_max: number | null;
	temp_min: number | null;
	precipitation_prob: number | null;
	condition_code: string;
	condition_text: string | null;
	uv_index_max?: number | null;
	precipitation_mm?: number | null; // mm totali del giorno
	snowfall_cm?: number | null;      // cm di neve fresca del giorno
}

export interface HourlyForecast {
	time: string;
	temp: number;
	precipitation_prob: number | null;
	condition_code: string;
	condition_text: string | null;
	feels_like?: number | null;       // °C percepiti
	humidity?: number | null;
	wind_speed?: number | null;       // m/s
	wind_direction?: number | null;   // gradi, 0 = da nord
	wind_gust?: number | null;        // m/s
	uv_index?: number | null;
	precipitation_mm?: number | null; // mm accumulati nell'ora
	/**
	 * Banda di incertezza della temperatura: percentili 10 e 90 fra i membri
	 * dell'ensemble. Presenti solo dove il modello copre l'orizzonte, quindi
	 * vanno sempre trattati come opzionali.
	 */
	temp_p10?: number | null;
	temp_p90?: number | null;
	/** Neve fresca dell'ora, in cm (non equivalente in acqua). */
	snowfall_cm?: number | null;
	/** Manto nevoso al suolo, in cm. */
	snow_depth_cm?: number | null;
	/** Quota dello zero termico, in metri. */
	freezing_level?: number | null;
	/** Temperatura della superficie del suolo, °C. */
	soil_temperature?: number | null;
	/** Temperatura dello strato 0-7 cm, °C: è lì che germinano i semi. */
	soil_temperature_root?: number | null;
	/** Contenuto d'acqua volumetrico dello strato 0-7 cm, m³/m³. */
	soil_moisture?: number | null;
	/** Evapotraspirazione di riferimento FAO dell'ora, mm. */
	evapotranspiration?: number | null;
	/** Deficit di pressione di vapore, kPa. */
	vapour_pressure_deficit?: number | null;
	/** Radiazione solare media dell'ora, W/m². */
	solar_irradiance?: number | null;
	/** Secondi di sole pieno nell'ora. */
	sunshine_duration?: number | null;
	/** Copertura nuvolosa totale dell'ora, %. */
	cloud_cover?: number | null;
	/** Copertura per quota, %: il tramonto nasce dalle nuvole alte. */
	cloud_cover_low?: number | null;
	cloud_cover_mid?: number | null;
	cloud_cover_high?: number | null;
	/** Energia potenziale convettiva disponibile, J/kg. */
	cape?: number | null;
	/** Lifted index, °C: negativo = instabile. */
	lifted_index?: number | null;
	/**
	 * Indice 0-100 di rischio temporali, derivato dagli indici convettivi.
	 * Presente solo dove i modelli li espongono.
	 */
	storm_index?: number | null;
	/** Probabilità di tuono in %, da WorldWeatherOnline. */
	thunder_prob?: number | null;
}

export interface AstronomyData {
	sunrise: string;
	sunset: string;
	moon_phase: string;
	moonrise?: string;
	moonset?: string;
	moon_illumination?: number; // percentuale di disco illuminato
}

/**
 * Previsione precipitazione minuto per minuto per la prossima ora.
 * Fonte: Apple WeatherKit (`forecastNextHour`), quindi presente solo dove Apple
 * copre il nowcast — Italia inclusa. I timestamp sono istanti UTC.
 */
export interface MinutelyPrecipitation {
	startTime: string;
	precipitationChance: number;    // 0-100
	precipitationIntensity: number; // mm/h
}

export interface ForecastNextHour {
	// `endTime` assente sull'ultimo segmento: Apple lo omette per dire
	// «fino alla fine della finestra».
	summary: { condition: string; startTime: string; endTime?: string }[];
	minutes: MinutelyPrecipitation[];
}

/** Dispersione di una grandezza fra le fonti che hanno risposto. */
export interface ConsensusSpread {
	spread: number; // deviazione standard pesata
	min: number;
	max: number;
}

/**
 * Quanto le fonti sono d'accordo: 100 = unanimi e numerose, 50 = nessuna
 * informazione utile (poche fonti o dispersione massima).
 */
export interface ConfidenceIndex {
	score: number;
	level: 'high' | 'medium' | 'low';
	sources_count: number;
	temperature: ConsensusSpread | null;
	precipitation_prob: ConsensusSpread | null;
}

/** Fase della precipitazione alla quota della località. */
export type SnowPhase = 'snow' | 'sleet' | 'rain';

/** Rischio gelate nelle prossime 24 ore. */
export type FrostLevel = 'none' | 'possible' | 'likely' | 'severe';

/**
 * Da dove viene la minima su cui è giudicato il rischio.
 *
 * Cambia il significato della frase: "minima 1°" e "minima al suolo 1°"
 * descrivono due notti diverse, e il backend usa soglie diverse per le due.
 */
export type FrostSource = 'soil' | 'air';

export interface FrostOutlook {
	level: FrostLevel;
	/** Temperatura minima prevista nella finestra, °C. */
	min_temp: number | null;
	/** Slot orario del minimo, nella stessa chiave locale degli hourly. */
	at: string | null;
	source: FrostSource;
}

/**
 * Neve e gelate nelle prossime 24 ore.
 *
 * Il backend lo omette quando non c'è niente da dire — niente manto, niente
 * neve prevista, nessun rischio di gelata e pioggia normale — quindi la sua
 * sola presenza è già il segnale che il pannello va mostrato.
 */
export interface SnowOutlook {
	/** Quota della località secondo i modelli, in metri. */
	elevation: number | null;
	/** Quota neve più bassa prevista nella finestra, in metri. */
	snow_line: number | null;
	/** Fase attesa alla quota della località; null se non è prevista precipitazione. */
	phase: SnowPhase | null;
	/** Manto nevoso presente adesso, in cm. */
	snow_depth_cm: number | null;
	/** Neve fresca attesa nella finestra, in cm. */
	snowfall_cm: number | null;
	frost: FrostOutlook;
}

/** Quanto è umido lo strato 0-7 cm del terreno. */
export type SoilMoistureLevel = 'very_dry' | 'dry' | 'adequate' | 'wet';

/** Che cosa fare dell'annaffiatoio. */
export type IrrigationAdvice = 'rain_expected' | 'water_now' | 'water_soon' | 'not_needed';

/**
 * Orto e giardino nelle prossime 24 ore.
 *
 * A differenza di `snow`, il backend manda questo blocco anche quando è tutto
 * tranquillo: «non serve innaffiare» è una risposta, e chi ha un orto la cerca.
 */
export interface GardenOutlook {
	/** Umidità volumetrica attuale dello strato 0-7 cm, m³/m³. */
	soil_moisture: number | null;
	moisture_level: SoilMoistureLevel | null;
	/** Temperatura media dello strato radicale nella finestra, °C. */
	soil_temperature: number | null;
	/** Evapotraspirazione attesa nella finestra, mm. */
	evapotranspiration_mm: number | null;
	/** Pioggia attesa nella finestra, mm. */
	rain_mm: number | null;
	/** Evapotraspirazione meno pioggia: positivo = il terreno perde acqua. */
	water_balance_mm: number | null;
	advice: IrrigationAdvice;
	/** Se lo strato radicale è abbastanza caldo per seminare. */
	sowing_ok: boolean | null;
}

/** Su quale piano è misurata la radiazione ricevuta. */
export type SolarPlane = 'tilted' | 'horizontal';

export interface SolarDay {
	/** Data locale, YYYY-MM-DD. */
	date: string;
	/** Resa specifica del giorno, kWh per kWp installato. */
	kwh_per_kwp: number;
	/** Ore di sole pieno, quando la fonte le dichiara. */
	sunshine_hours: number | null;
	/** Picco di irraggiamento del giorno, W/m². */
	peak_w: number;
}

/**
 * Resa fotovoltaica prevista.
 *
 * Il backend dà la resa **specifica**, in kWh per kWp: è la grandezza fisica,
 * indipendente dalla taglia dell'impianto. Moltiplicarla per i kWp dell'utente
 * è una moltiplicazione e sta qui, così la risposta in cache resta la stessa
 * per tutti quelli sulla stessa località.
 */
export interface SolarOutlook {
	plane: SolarPlane;
	/** Inclinazione e orientamento assunti, gradi (azimut: 0 = sud). */
	tilt_deg: number;
	azimuth_deg: number;
	/** Rapporto di prestazione usato nella stima. */
	performance_ratio: number;
	days: SolarDay[];
}

/** Fasce dei due indici del cielo. */
export type SkyLevel = 'plain' | 'fair' | 'good' | 'excellent';

export interface SkyEvent {
	/** Slot orario valutato, nella chiave locale degli hourly. */
	at: string;
	score: number;
	level: SkyLevel;
}

export interface StargazingOutlook {
	score: number;
	level: SkyLevel;
	/** Copertura media della notte, %. */
	cloud_cover: number;
	/** Percentuale di disco lunare illuminato, quando la conosciamo. */
	moon_illumination: number | null;
}

/**
 * Tramonti e cielo notturno.
 *
 * Nasce dall'osservazione che la copertura totale non basta: un tramonto
 * memorabile vuole nuvole **alte** illuminate e l'orizzonte libero, e un cielo
 * terso e uno coperto danno entrambi un tramonto ordinario per ragioni opposte.
 */
export interface SkyOutlook {
	sunset: SkyEvent | null;
	sunrise: SkyEvent | null;
	stargazing: StargazingOutlook | null;
}

/** Stato del mare, nella scala dei bollettini italiani. */
export type SeaState = 'calm' | 'slight' | 'moderate' | 'rough';

/**
 * Onde e temperatura dell'acqua.
 *
 * Presente solo dove il modello d'onda di Open-Meteo copre, cioè sulle coste:
 * si auto-esclude nell'entroterra, quindi la presenza del blocco è già il test
 * di costa.
 */
export interface SeaOutlook {
	/** Temperatura dell'acqua adesso, °C. */
	sea_temperature: number | null;
	/** Altezza d'onda significativa adesso, metri. */
	wave_height: number | null;
	wave_direction: number | null;
	/** Periodo dell'onda, secondi. */
	wave_period: number | null;
	/** Mare lungo adesso, metri. */
	swell_height: number | null;
	state: SeaState;
	/** Onda massima attesa nelle prossime 24 ore, metri. */
	max_wave_24h: number | null;
	max_wave_at: string | null;
}

/** Attività valutate dagli indici «buona giornata per…». */
export type ActivityId = 'running' | 'cycling' | 'laundry';

export interface ActivityScore {
	id: ActivityId;
	label: string;
	/** 0-100. */
	score: number;
	/**
	 * Il fattore che tiene basso il punteggio, quando ce n'è uno. È
	 * l'informazione che rende il numero utile: «65» non dice niente, «65,
	 * limita il vento» dice se rimandare o cambiare percorso.
	 */
	limiting: string | null;
}

/**
 * «Oggi è una buona giornata per…», calcolato dai dati che già aggreghiamo.
 *
 * Non viene da un'API di indici a consumo: il piano gratuito di AccuWeather dà
 * 50 chiamate al giorno e ne usiamo già 3 per cache miss, quindi tre indici
 * dimezzerebbero le previsioni servibili.
 */
export interface ActivitiesOutlook {
	/** Giorno locale della finestra valutata. */
	date: string;
	from: string;
	to: string;
	activities: ActivityScore[];
}

export interface WeatherAlert {
	id: string;
	areaId?: string;
	areaName?: string;
	certainty: string;
	countryCode?: string;
	description: string;
	effectiveTime: string;
	expireTime: string;
	issuedTime?: string;
	eventSource?: string;
	severity: 'minor' | 'moderate' | 'severe' | 'extreme' | string;
	source?: string;
	urgency?: string;
	detailsUrl?: string;
	providerSource?: string;
	event?: string;
	headline?: string;
}

export interface ForecastResponse {
	location: {
		lat: number;
		lon: number;
	};
	generated_at: string;
	sources_used: string[];
	/**
	 * Offset locale della località rispetto a UTC, in secondi. Le chiavi di
	 * `hourly` sono in ora locale: senza questo campo non si può dire quale
	 * slot corrisponde ad "adesso" per una località in un altro fuso.
	 */
	utc_offset_seconds?: number;
	current: ForecastCurrent;
	confidence?: ConfidenceIndex | null;
	/** Pollini: presenti solo dove il modello CAMS copre, cioè in Europa. */
	pollen?: PollenReading[];
	/** Neve e gelate: presente solo quando c'è qualcosa da segnalare. */
	snow?: SnowOutlook;
	/** Orto: presente ovunque Open-Meteo dia i dati agronomici. */
	garden?: GardenOutlook;
	/** Fotovoltaico: resa specifica per giorno. */
	solar?: SolarOutlook;
	/** Cielo: qualità di alba/tramonto e osservazione astronomica. */
	sky?: SkyOutlook;
	/** Mare: presente solo sulle località costiere. */
	sea?: SeaOutlook;
	/** «Buona giornata per…» sulla prossima finestra diurna. */
	activities?: ActivitiesOutlook;
	daily?: DailyForecast[];
	hourly?: HourlyForecast[];
	astronomy?: AstronomyData;
	forecastNextHour?: ForecastNextHour;
	alerts?: WeatherAlert[];
}

export interface WeatherSource {
	id: string;
	name: string;
	weight: number;
	active: boolean;
	description: string;
	lastError: string | null;
	lastResponseMs: number | null;
}

export interface SourcesResponse {
	sources: WeatherSource[];
}

/** Una riga di `GET /api/accuracy`: quanto una fonte si è avvicinata all'osservato. */
export interface SourceAccuracy {
	source_id: string;
	metric: string;
	/** Errore medio assoluto in °C rispetto alla temperatura osservata. */
	mae: number;
	sample_count: number;
	window_days: number;
	observation_source: string | null;
	last_computed_at: string | null;
	/** 1 / (1 + MAE) quando i campioni bastano, altrimenti 1. */
	weight_multiplier: number;
	/** Se false il MAE è mostrato ma non pesa ancora sull'aggregazione. */
	affects_weight: boolean;
}

export interface AccuracyResponse {
	window_days: number;
	min_samples_for_weight: number;
	observation_lag_days: number;
	metric_note: string;
	sources: SourceAccuracy[];
}

export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'snow' | 'storm' | 'fog' | 'unknown';

/** Una fascia delle prossime 48 ore, con il testo di Claude. */
export interface BriefingPeriod {
	id: string;
	label: string;
	text: string;
	temp_min: number;
	temp_max: number;
	precipitation_prob: number | null;
	gust_kmh: number | null;
	/** Calcolata dal backend, non dal modello. */
	confidence: 'alta' | 'media' | 'bassa';
	reasons: string[];
}

export interface BriefingAlert {
	/** Lo stesso id dell'allerta nella previsione. */
	id: string;
	explanation: string;
	advice: string;
}

/** Risposta di `GET /api/ai/briefing`. */
export interface Briefing {
	generated_at: string;
	title: string;
	day: string;
	/** Confronto con la media climatica; assente se l'archivio non risponde. */
	comparison: string | null;
	reliability: string;
	periods: BriefingPeriod[];
	air: string | null;
	sources: string | null;
	alerts: BriefingAlert[];
	normal: { period: string; temp_max: number; temp_min: number } | null;
}

export interface ChatTurn {
	role: 'user' | 'assistant';
	text: string;
}

export interface ChatAnswer {
	answer: string;
	/** Domande rimaste oggi a questo utente. */
	remaining: number;
}

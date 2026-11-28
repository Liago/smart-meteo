import Foundation

/// Preferenze delle schede «Per te».
///
/// Vivono in `UserDefaults` e non toccano il backend, per la stessa ragione
/// della potenza dell'impianto fotovoltaico: sono un dato dell'utente, non
/// della previsione, e nella richiesta frammenterebbero la cache per utente.
enum ForYouPrefs {
    static let enabledKey = "smart-meteo-foryou-enabled"
    static let orderKey = "smart-meteo-foryou-order"

    static var defaultEnabledRaw: String {
        raw(ForYouKey.allCases.filter(\.onByDefault))
    }

    static var defaultOrderRaw: String {
        raw(ForYouKey.allCases)
    }

    static func raw(_ keys: [ForYouKey]) -> String {
        keys.map(\.rawValue).joined(separator: ",")
    }

    static func keys(_ raw: String) -> [ForYouKey] {
        raw.split(separator: ",").compactMap { ForYouKey(rawValue: String($0)) }
    }

    /// L'ordine salvato, completato con le schede che non contiene.
    ///
    /// Una scheda aggiunta dopo che l'utente ha già riordinato le sue non deve
    /// restare invisibile per sempre: le nuove finiscono in fondo.
    static func order(_ raw: String) -> [ForYouKey] {
        let salvate = keys(raw)
        return salvate + ForYouKey.allCases.filter { !salvate.contains($0) }
    }
}

/// Quanto conta oggi una scheda, da 0 a 100: **urgenza per chi legge**, non
/// quanto è bella la giornata.
///
/// È il porting di `frontend-web/lib/dashboard.ts` (`rankInsights`), con gli
/// stessi numeri: due client che ordinano le stesse schede in due modi diversi
/// sarebbero un difetto, non una scelta. Un ordine fisso è sbagliato per
/// costruzione — metteva il mare sopra una gelata forte a gennaio — e il
/// difetto non si vede, perché una scheda plausibile resta plausibile anche
/// nel posto sbagliato.
///
/// L'ordine scelto dall'utente nelle impostazioni resta, come **spareggio**:
/// a parità di urgenza decide lui, non `sort`.
enum ForYouRelevance {

    static func score(_ key: ForYouKey, forecast: ForecastResponse) -> Double {
        switch key {
        case .snow: return forecast.snow.map(snow) ?? 0
        case .pollen: return forecast.pollen.map(pollen) ?? 0
        case .sea: return forecast.sea.map(sea) ?? 0
        case .garden: return forecast.garden.map(garden) ?? 0
        case .activities: return forecast.activities.map(activities) ?? 0
        case .sky: return forecast.sky.map(sky) ?? 0
        // Costante e bassa: risponde a «quanto produrrà l'impianto», una
        // domanda di pianificazione di chi l'impianto ce l'ha, non a «devo
        // cambiare i piani di oggi».
        case .solar: return 22
        }
    }

    /// Le schede ordinate per urgenza, a parità secondo l'ordine dell'utente.
    static func rank(_ cards: [ForYouCard], forecast: ForecastResponse, userOrder: [ForYouKey]) -> [ForYouCard] {
        cards.sorted { a, b in
            let sa = score(a.key, forecast: forecast)
            let sb = score(b.key, forecast: forecast)
            if sa != sb { return sa > sb }
            return (userOrder.firstIndex(of: a.key) ?? 99) < (userOrder.firstIndex(of: b.key) ?? 99)
        }
    }

    /// Il backend manda il blocco solo quando c'è qualcosa da dire: la sola
    /// presenza vale già molto. Sopra tutto la gelata, l'unico dato per cui si
    /// esce di casa la sera a coprire le piante.
    private static func snow(_ snow: SnowOutlook) -> Double {
        var candidati: [Double] = [55]
        switch snow.frost.level {
        case "severe": candidati.append(98)
        case "likely": candidati.append(88)
        case "possible": candidati.append(70)
        default: break
        }
        if let fresh = snow.snowfallCm, fresh > 0 { candidati.append(85) }
        if let depth = snow.snowDepthCm, depth >= 1 { candidati.append(60) }
        return candidati.max() ?? 55
    }

    private static func pollen(_ pollen: [PollenReading]) -> Double {
        let livelli: [String: Double] = ["very_high": 82, "high": 68, "moderate": 42, "low": 16, "none": 6]
        return pollen.map { livelli[$0.dailyLevel] ?? 0 }.max() ?? 0
    }

    /// Un mare calmo adesso che diventa mosso nel pomeriggio è **più**
    /// interessante di uno che resta mosso: è il caso in cui si sbaglia a
    /// uscire in barca.
    private static func sea(_ sea: SeaOutlook) -> Double {
        let base: Double
        switch sea.state {
        case "rough": base = 78
        case "moderate": base = 58
        case "slight": base = 34
        default: base = 24
        }
        var peggiora = false
        if let massimo = sea.maxWave24h, let adesso = sea.waveHeight {
            peggiora = massimo >= 1 && massimo >= adesso * 1.5
        }
        return min(90, base + (peggiora ? 12 : 0))
    }

    private static func garden(_ garden: GardenOutlook) -> Double {
        switch garden.advice {
        case "water_now": return 62
        case "rain_expected": return 48
        case "water_soon": return 36
        default: return 24
        }
    }

    /// Contano ai due estremi: una giornata ottima per uscire è una notizia, e
    /// lo è anche una in cui niente funziona.
    private static func activities(_ activities: ActivitiesOutlook) -> Double {
        guard let best = activities.activities.map(\.score).max() else { return 0 }
        if best >= 80 { return 52 }
        if best <= 40 { return 44 }
        return 34
    }

    private static func sky(_ sky: SkyOutlook) -> Double {
        let livelli: [String: Double] = ["excellent": 60, "good": 44, "fair": 26, "plain": 12]
        let presenti = [sky.sunset?.level, sky.sunrise?.level, sky.stargazing?.level].compactMap { $0 }
        return presenti.map { livelli[$0] ?? 0 }.max() ?? 0
    }
}

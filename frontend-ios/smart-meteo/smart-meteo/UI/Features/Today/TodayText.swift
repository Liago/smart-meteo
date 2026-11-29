import SwiftUI

/// Le frasi e i calcoli della tab «Oggi», fuori dalle viste perché così sono
/// verificabili da un test senza costruire una `View`.
///
/// Il nucleo viene dalla hero del ridisegno di settembre (`HeroText`, che
/// conserva il nome): la frase discorsiva, il nowcast «Pioggia fra 12 minuti»,
/// le note di vento e UV. Il revamp ha cambiato la scena, non le parole.
enum HeroText {

    static func temperature(_ value: Double?) -> String {
        Units.temp(value)
    }

    static func range(_ day: DailyForecast?) -> String {
        guard let day, let hi = day.tempMax, let lo = day.tempMin else { return "—" }
        return "\(Units.temp(hi)) / \(Units.temp(lo))"
    }

    /// La condizione in parole.
    ///
    /// Alcune fonti mandano in `condition_text` il **codice WMO** invece della
    /// frase («3» per coperto), e la hero lo scriveva così com'era. Un numero
    /// passa dall'etichetta italiana del codice; «UNKNOWN» dalla famiglia.
    static func conditionText(_ current: ForecastCurrent, condition: SkyCondition) -> String {
        let testo = current.conditionText.trimmingCharacters(in: .whitespaces)
        if let codice = Int(testo) ?? (testo.isEmpty ? current.conditionCode.flatMap { Int($0) } : nil) {
            let label = WeatherDescriptionEngine.conditionLabel(for: codice)
            return label.prefix(1).uppercased() + label.dropFirst()
        }
        if testo.isEmpty || testo.uppercased() == "UNKNOWN" { return condition.label }
        return testo
    }

    /// «Max 11° · Min 4° · Percepita 7°», con i pezzi che ci sono.
    static func summary(current: ForecastCurrent, today: DailyForecast?) -> String {
        var parti: [String] = []
        if let day = today, let hi = day.tempMax, let lo = day.tempMin {
            parti.append("Max \(Units.temp(hi))")
            parti.append("Min \(Units.temp(lo))")
        }
        if current.feelsLike != nil {
            parti.append("Percepita \(temperature(current.feelsLike))")
        }
        return parti.joined(separator: " · ")
    }

    /// La riga discorsiva: condizione e, quando c'è, il vento.
    ///
    /// Deliberatamente corta — due righe al massimo. Qui serve la frase che si
    /// legge senza fermarsi, non il bollettino.
    static func narrative(current: ForecastCurrent, condition: SkyCondition) -> String {
        let apertura: String
        switch condition {
        case .clear: apertura = "Sole pieno"
        case .cloudy: apertura = "Cielo coperto"
        case .rain: apertura = "Pioggia in arrivo"
        case .snow: apertura = "Neve in arrivo"
        case .storm: apertura = "Temporali in transito"
        }

        // La soglia degli 8 km/h resta in km/h: è il confine fra «aria calma»
        // e «si sente», e non cambia perché l'utente legge in nodi.
        guard let vento = current.windSpeed, vento * 3.6 >= 8 else {
            return "\(apertura), aria calma."
        }
        guard let direzione = current.windDirectionLabel else {
            return "\(apertura), \(Units.windSpeed(fromMs: vento)) di vento."
        }
        // Le sigle («NNW») restano maiuscole; una parola («nord-ovest») no.
        let da = direzione.count <= 3 ? direzione.uppercased() : direzione.lowercased()
        return "\(apertura), brezza da \(da)."
    }

    // MARK: Nowcast

    /// Soglia oltre la quale un minuto conta come bagnato.
    static let WET_CHANCE: Double = 50
    /// Minuti asciutti consecutivi prima di annunciare che la pioggia è finita.
    ///
    /// Tre e non uno: un solo minuto sotto soglia in mezzo a un rovescio è
    /// rumore del modello, e annunciare «smette adesso» a chi è sotto l'acqua
    /// è il modo più rapido di far disinstallare un'app meteo.
    static let DRY_RUN = 3

    /// Un minuto del nowcast, con quanto manca da adesso.
    struct MinuteSlot {
        let offset: Int
        let chance: Double
        /// mm/h.
        var intensity: Double = 0

        var isWet: Bool { chance >= HeroText.WET_CHANCE }
    }

    /// I minuti ancora futuri, con l'attesa calcolata sull'istante vero.
    ///
    /// L'indice nell'array non basta: il nowcast viaggia dentro la risposta in
    /// cache, che vale trenta minuti, quindi il primo elemento può essere di
    /// mezz'ora fa.
    static func upcomingMinutes(_ nextHour: ForecastNextHour?, now: Date = Date()) -> [MinuteSlot] {
        guard let minutes = nextHour?.minutes else { return [] }

        let conFrazioni = ISO8601DateFormatter()
        conFrazioni.formatOptions = [.withInternetDateTime, .withFractionalSeconds]

        return minutes.compactMap { minute in
            guard let istante = conFrazioni.date(from: minute.startTime)
                ?? ISO8601DateFormatter().date(from: minute.startTime) else { return nil }
            let offset = Int(istante.timeIntervalSince(now) / 60)
            guard offset >= 0 else { return nil }
            return MinuteSlot(
                offset: offset,
                chance: minute.precipitationChance,
                intensity: minute.precipitationIntensity
            )
        }
    }

    /// «Pioggia fra 12 minuti» o «Smette fra 20», o niente.
    ///
    /// Niente è il caso normale, ed è giusto così: una riga che dice «asciutto»
    /// ogni giorno sereno diventa invisibile, e quando serve davvero non la
    /// legge più nessuno. Per lo stesso motivo la card del nowcast compare solo
    /// quando questa frase esiste.
    static func nowcastLine(_ nextHour: ForecastNextHour?, now: Date = Date()) -> String? {
        let slots = upcomingMinutes(nextHour, now: now)
        guard slots.count > DRY_RUN else { return nil }

        if slots[0].isWet {
            // Prima finestra di tre minuti asciutti consecutivi.
            for i in 0..<(slots.count - DRY_RUN) where slots[i...].prefix(DRY_RUN).allSatisfy({ !$0.isWet }) {
                let fra = slots[i].offset
                return fra <= 1 ? "Sta smettendo" : "Smette fra \(fra) minuti"
            }
            return "Pioggia per tutta l'ora"
        }

        guard let inizio = slots.first(where: { $0.isWet }) else { return nil }
        return inizio.offset <= 1 ? "Inizia a piovere adesso" : "Pioggia fra \(inizio.offset) minuti"
    }

    /// La seconda riga del nowcast: quanto forte, dall'intensità di picco.
    static func nowcastDetail(_ nextHour: ForecastNextHour?, now: Date = Date()) -> String? {
        let bagnati = upcomingMinutes(nextHour, now: now).filter(\.isWet)
        guard let picco = bagnati.map(\.intensity).max() else { return nil }

        let intensita = PrecipIntensity.classify(picco)
        let parola = intensita == PrecipIntensity.none ? "Pioviggine" : intensita.label
        return "\(parola), fino a \(Units.precipRate(picco))."
    }

    // MARK: Tessere

    /// La velocità del vento con l'unità scelta. La usa anche il dettaglio
    /// orario, nella tessera «Vento».
    static func wind(_ msValue: Double?) -> String {
        Units.windSpeed(fromMs: msValue)
    }

    static func windNote(_ current: ForecastCurrent) -> String {
        var parti: [String] = []
        if let gust = current.windGust {
            parti.append("Raffiche fino a \(Units.windValue(fromMs: gust))")
        }
        if let direzione = current.windDirectionLabel {
            parti.append("da \(direzione)")
        }
        return parti.isEmpty ? "Senza raffiche" : parti.joined(separator: " · ")
    }

    static func uv(_ value: Double?) -> String {
        guard let value else { return "—" }
        return "\(Int(value.rounded()))"
    }

    /// L'indice UV da solo non dice cosa fare: la fascia sì.
    static func uvNote(_ value: Double?) -> String {
        guard let value else { return "Dato non disponibile" }
        switch Int(value.rounded()) {
        case ..<3: return "Basso, nessuna protezione"
        case 3..<6: return "Moderato, crema consigliata"
        case 6..<8: return "Alto, evita le ore centrali"
        case 8..<11: return "Molto alto, stai all'ombra"
        default: return "Estremo, meglio non uscire"
        }
    }

    static func uvLevel(_ value: Double?) -> String {
        guard let value else { return "" }
        switch Int(value.rounded()) {
        case ..<3: return "Basso"
        case 3..<6: return "Moderato"
        case 6..<8: return "Alto"
        case 8..<11: return "Molto alto"
        default: return "Estremo"
        }
    }

    /// Qualità dell'aria: l'indice europeo quando c'è, l'EPA 1-6 come ripiego.
    ///
    /// Restituisce valore, giudizio e posizione 0…1 sulla barra. L'europeo è
    /// preferito perché è quello che il resto dell'app (schede, avvisi
    /// personali) già usa per le soglie.
    static func air(_ current: ForecastCurrent) -> (value: String, label: String, ratio: Double, note: String)? {
        if let eu = current.airQuality?.europeanAqi {
            let label: String
            switch eu {
            case ..<20: label = "Buona"
            case 20..<40: label = "Discreta"
            case 40..<60: label = "Moderata"
            case 60..<80: label = "Scadente"
            case 80..<100: label = "Molto scadente"
            default: label = "Pessima"
            }
            return ("\(Int(eu.rounded()))", label, min(eu / 100, 1), "Indice europeo")
        }
        if let epa = current.aqi {
            let labels = ["Buona", "Moderata", "Insalubre per i sensibili", "Insalubre", "Molto insalubre", "Pericolosa"]
            let index = max(0, min(labels.count - 1, Int(epa.rounded()) - 1))
            return ("\(Int(epa.rounded()))", labels[index], Double(index) / 5, "Indice EPA, da 1 a 6")
        }
        return nil
    }

    /// La visibilità in parole: sotto il chilometro è nebbia, e lo si dice.
    static func visibilityNote(_ km: Double) -> String {
        switch km {
        case ..<1: return "Nebbia"
        case 1..<4: return "Foschia"
        case 4..<10: return "Discreta"
        default: return "Buona"
        }
    }

    /// La pressione da sola è un numero; la fascia dice che tempo porta.
    static func pressureNote(_ hpa: Double) -> String {
        switch hpa {
        case ..<1005: return "Bassa: tempo instabile"
        case 1005..<1020: return "Nella norma"
        default: return "Alta: tempo stabile"
        }
    }

    /// Ora da una data ISO o da una chiave locale: i provider non concordano
    /// sul formato, e l'astronomia arriva talvolta con il fuso e talvolta senza.
    static func hour(_ value: String?) -> String? {
        guard let value else { return nil }

        if value.count >= 16 {
            let start = value.index(value.startIndex, offsetBy: 11)
            let end = value.index(value.startIndex, offsetBy: 16)
            let candidato = String(value[start..<end])
            if candidato.contains(":") { return candidato }
        }

        // Formati brevi tipo «06:45 AM» di WorldWeatherOnline.
        if let range = value.range(of: #"\d{1,2}:\d{2}"#, options: .regularExpression) {
            return String(value[range])
        }
        return nil
    }

    // MARK: Ore

    /// Le ore da adesso in avanti, **nell'ora della località**.
    ///
    /// Il fuso conta: le chiavi di `hourly` sono locali, e confrontarle con
    /// l'ora del telefono farebbe partire la striscia dall'ora sbagliata per
    /// chiunque guardi una località in un altro fuso.
    static func upcomingHours(_ forecast: ForecastResponse, now: Date = Date()) -> [HourlyForecast] {
        guard let hourly = forecast.hourly, !hourly.isEmpty else { return [] }

        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd'T'HH:00"
        formatter.timeZone = localZone(forecast)
        let adesso = formatter.string(from: now)

        let future = hourly.filter { $0.time >= adesso }
        // Se la risposta è vecchia e non c'è più nessuna ora futura, meglio le
        // ultime disponibili che una striscia vuota.
        let scelte = future.isEmpty ? Array(hourly.suffix(24)) : future
        return Array(scelte.prefix(24))
    }

    static func localZone(_ forecast: ForecastResponse) -> TimeZone {
        TimeZone(secondsFromGMT: forecast.utcOffsetSeconds ?? TimeZone.current.secondsFromGMT()) ?? .current
    }

    // MARK: Sole e luna

    /// «9 h 4 min di luce», dalla differenza fra alba e tramonto «HH:mm».
    static func daylight(sunrise: String?, sunset: String?) -> String? {
        guard let alba = minutes(sunrise), let tramonto = minutes(sunset), tramonto > alba else { return nil }
        let durata = tramonto - alba
        return "\(durata / 60) h \(durata % 60) min di luce"
    }

    /// Minuti dalla mezzanotte di un orario «HH:mm».
    static func minutes(_ clock: String?) -> Int? {
        guard let clock else { return nil }
        let parti = clock.split(separator: ":").compactMap { Int($0) }
        guard parti.count >= 2 else { return nil }
        return parti[0] * 60 + parti[1]
    }

    /// La fase lunare in italiano, con il suo simbolo.
    ///
    /// Il nome arriva in italiano dal calcolo del backend («Gibbosa Crescente»)
    /// o in inglese da WeatherAPI («Waxing Gibbous»). L'ordine dei controlli
    /// conta: «gibbosa» e «quarto» vanno riconosciuti prima di «crescente» e
    /// «calante», che compaiono anche nei loro nomi.
    static func moonPhase(_ name: String?) -> (label: String, symbol: String)? {
        guard let name, !name.isEmpty else { return nil }
        let p = name.lowercased()
        let calante = p.contains("calante") || p.contains("waning")
        if p.contains("nuova") || p.contains("new") { return ("Luna nuova", "moonphase.new.moon") }
        if p.contains("piena") || p.contains("full") { return ("Luna piena", "moonphase.full.moon") }
        if p.contains("primo quarto") || p.contains("first quarter") { return ("Primo quarto", "moonphase.first.quarter") }
        if p.contains("ultimo quarto") || p.contains("last quarter") || p.contains("third quarter") {
            return ("Ultimo quarto", "moonphase.last.quarter")
        }
        if p.contains("gibbosa") || p.contains("gibbous") {
            return calante
                ? ("Gibbosa calante", "moonphase.waning.gibbous")
                : ("Gibbosa crescente", "moonphase.waxing.gibbous")
        }
        return calante
            ? ("Luna calante", "moonphase.waning.crescent")
            : ("Luna crescente", "moonphase.waxing.crescent")
    }

    /// Notte se l'ora sta prima dell'alba o dopo il tramonto. Senza astronomia
    /// si ripiega su 20-6, che sbaglia di un'ora d'estate e mai di più.
    static func isNight(_ hh: String, sunrise: String?, sunset: String?) -> Bool {
        guard let h = Int(hh) else { return false }
        let alba = sunrise.flatMap { Int($0.prefix(2)) } ?? 6
        let tramonto = sunset.flatMap { Int($0.prefix(2)) } ?? 20
        return h < alba || h > tramonto
    }

    /// Se nella località adesso è notte, dall'ora locale e dall'astronomia.
    static func isNightNow(_ forecast: ForecastResponse, now: Date = Date()) -> Bool {
        isNight(
            String(currentClock(forecast, now: now).prefix(2)),
            sunrise: hour(forecast.astronomy?.sunrise),
            sunset: hour(forecast.astronomy?.sunset)
        )
    }

    private static func currentClock(_ forecast: ForecastResponse, now: Date) -> String {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm"
        formatter.timeZone = localZone(forecast)
        return formatter.string(from: now)
    }

    // MARK: Intestazione

    /// «Aggiornato 2 min fa · 9 fonti».
    static func subtitle(_ forecast: ForecastResponse?, now: Date = Date()) -> String {
        guard let forecast else { return "In aggiornamento…" }

        let n = forecast.sourcesUsed.count
        let fonti = "\(n) font\(n == 1 ? "e" : "i")"
        guard let quando = relativeUpdate(forecast.generatedAt, now: now) else { return fonti }
        return "\(quando) · \(fonti)"
    }

    /// «Aggiornato 2 min fa», dalla data ISO della risposta.
    static func relativeUpdate(_ generatedAt: String, now: Date = Date()) -> String? {
        let conFrazioni = ISO8601DateFormatter()
        conFrazioni.formatOptions = [.withInternetDateTime, .withFractionalSeconds]

        guard let quando = conFrazioni.date(from: generatedAt)
            ?? ISO8601DateFormatter().date(from: generatedAt) else { return nil }

        let minuti = Int(now.timeIntervalSince(quando) / 60)
        switch minuti {
        case ..<1: return "Aggiornato adesso"
        case 1: return "Aggiornato 1 min fa"
        case 2..<60: return "Aggiornato \(minuti) min fa"
        case 60..<120: return "Aggiornato 1 ora fa"
        default: return "Aggiornato \(minuti / 60) ore fa"
        }
    }
}

// MARK: - Allerte

enum AlertText {
    static let rank = ["extreme": 0, "severe": 1, "moderate": 2, "minor": 3]

    /// Le più gravi in cima: l'ordine di lettura segue l'urgenza, non l'ordine
    /// in cui i provider hanno risposto.
    static func ordered(_ alerts: [WeatherAlert]) -> [WeatherAlert] {
        alerts.sorted { (rank[$0.severity.lowercased()] ?? 4) < (rank[$1.severity.lowercased()] ?? 4) }
    }

    /// Il titolo dell'allerta più grave, con il conteggio quando ce n'è più di
    /// una: «e altre 2» dice che vale la pena aprire.
    static func headline(_ alerts: [WeatherAlert]) -> String? {
        guard let worst = ordered(alerts).first else { return nil }
        let titolo = AlertCardView.title(worst)
        guard alerts.count > 1 else { return titolo }
        return "\(titolo) · e altre \(alerts.count - 1)"
    }

    /// «Fino alle 6:00 · MeteoAlarm».
    static func detail(_ alert: WeatherAlert) -> String {
        var parti: [String] = []
        if let finestra = AlertCardView.window(alert) {
            parti.append(finestra.prefix(1).uppercased() + finestra.dropFirst())
        }
        if let fonte = alert.providerSource ?? alert.source ?? alert.eventSource {
            parti.append(fonte)
        }
        return parti.joined(separator: " · ")
    }
}

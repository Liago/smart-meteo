import SwiftUI

/// La tab «Settimana».
///
/// Sette righe con la barra dell'escursione, e un giorno che si apre al tocco
/// sulle sue fasce orarie, i millimetri e le raffiche. È il vecchio «Prossimi
/// giorni» promosso a schermata, con due cambi deliberati:
///
/// - **oggi è la prima riga.** Nella dashboard restava fuori perché l'hero lo
///   copriva già; in una tab propria la settimana senza oggi sarebbe un elenco
///   che comincia da domani senza dirlo;
/// - **la scala delle barre è quella della settimana**, non più −5…40 °C. La
///   scala fissa rendeva confrontabili schermate di mesi diversi, ma a
///   novembre schiacciava sette giorni fra 0 e 11 gradi in un quarto della
///   barra, e il confronto fra un giorno e l'altro — l'unica domanda che questa
///   schermata deve rispondere — diventava una questione di pixel. Il numero
///   assoluto resta scritto ai due lati.
struct WeekView: View {
    @ObservedObject private var units = UnitPrefs.shared
    @EnvironmentObject var appState: AppState

    @State private var openDay: String?
    @State private var detail: HourlyDetailTarget?

    private var forecast: ForecastResponse? {
        if case .success(let forecast) = appState.weatherState { return forecast }
        return nil
    }

    private var theme: WeatherTheme { WeatherTheme.of(SkyCondition.from(forecast?.current)) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    if let forecast {
                        let days = DailyRowsView.upcoming(forecast.daily ?? [])
                        if days.isEmpty {
                            ContentUnavailableView(
                                "Previsione a più giorni non disponibile",
                                systemImage: "calendar.badge.exclamationmark"
                            )
                            .padding(.top, 60)
                        } else {
                            if let summary = WeekText.summary(days) {
                                MeteoCard {
                                    Label {
                                        Text(summary).font(.body)
                                    } icon: {
                                        Image(systemName: "text.alignleft")
                                            .foregroundStyle(theme.accent)
                                    }
                                }
                            }
                            list(days, forecast: forecast)
                        }
                    } else {
                        ContentUnavailableView(
                            "Nessuna previsione",
                            systemImage: "calendar",
                            description: Text("La settimana compare appena arriva la previsione della località.")
                        )
                        .padding(.top, 60)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
            }
            .background(Duet.page)
            .navigationTitle("Settimana")
            .navigationSubtitle(appState.currentLocationName)
        }
        .hourlyDetailSheet($detail, forecast: forecast, theme: theme)
        .onChange(of: appState.currentLocationName) { _, _ in
            openDay = nil
        }
    }

    // MARK: - Elenco

    private func list(_ days: [DailyForecast], forecast: ForecastResponse) -> some View {
        let scale = WeekText.scale(days)

        return MeteoCard(padding: 0) {
            VStack(spacing: 0) {
                ForEach(Array(days.enumerated()), id: \.element.date) { index, day in
                    if index > 0 {
                        Divider().padding(.leading, 16)
                    }
                    WeekRow(
                        day: day,
                        scale: scale,
                        isOpen: openDay == day.date,
                        hourly: forecast.hourly ?? [],
                        onToggle: {
                            HapticManager.light()
                            withAnimation(Duet.section) {
                                openDay = openDay == day.date ? nil : day.date
                            }
                        },
                        onOpenDetail: {
                            detail = HourlyDetailTarget(id: day.date, metric: .precipitation)
                        }
                    )
                }
            }
        }
    }
}

// MARK: - Riga

private struct WeekRow: View {
    let day: DailyForecast
    let scale: ClosedRange<Double>
    let isOpen: Bool
    let hourly: [HourlyForecast]
    let onToggle: () -> Void
    let onOpenDetail: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            Button(action: onToggle) {
                HStack(spacing: 10) {
                    Text(DailyRowsView.dayLabel(day.date))
                        .font(.body.weight(.semibold))
                        .frame(width: 50, alignment: .leading)

                    WeatherGlyph(symbol: WeatherSymbol.name(for: day.conditionCode), size: 22)

                    Text(DailyRowsView.probText(day.precipitationProb))
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Duet.dataBlue)
                        .frame(width: 36, alignment: .leading)

                    Text(Units.temp(day.tempMin))
                        .font(.body)
                        .foregroundStyle(.secondary)
                        .monospacedDigit()
                        .frame(width: 36, alignment: .trailing)

                    RangeBar(low: day.tempMin, high: day.tempMax, scale: scale)

                    Text(Units.temp(day.tempMax))
                        .font(.body.weight(.semibold))
                        .monospacedDigit()
                        .frame(width: 36, alignment: .trailing)
                }
                .padding(.horizontal, 16)
                .frame(minHeight: 54)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(accessibilityLabel)
            .accessibilityHint(isOpen ? "Chiude il dettaglio del giorno" : "Apre il dettaglio del giorno")

            if isOpen {
                expanded
                    .padding(.horizontal, 16)
                    .padding(.bottom, 16)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }

    private var accessibilityLabel: String {
        var parti = [DailyRowsView.dayLabel(day.date), day.conditionText ?? ""]
        parti.append("minima \(Units.temp(day.tempMin)), massima \(Units.temp(day.tempMax))")
        if let p = day.precipitationProb, p >= 1 {
            parti.append("pioggia al \(Int(p.rounded())) per cento")
        }
        return parti.filter { !$0.isEmpty }.joined(separator: ", ")
    }

    private var slots: [HourlyForecast] {
        let wanted: Set<String> = ["06", "09", "12", "15", "18", "21"]
        return hourly.filter {
            $0.time.hasPrefix(day.date) && wanted.contains(String($0.time.dropFirst(11).prefix(2)))
        }
    }

    private var maxGust: Double? {
        hourly.filter { $0.time.hasPrefix(day.date) }.compactMap(\.windGust).max()
    }

    private var expanded: some View {
        VStack(alignment: .leading, spacing: 14) {
            if !slots.isEmpty {
                HStack {
                    ForEach(slots) { hour in
                        VStack(spacing: 6) {
                            Text(String(hour.time.dropFirst(11).prefix(2)))
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(.secondary)
                            WeatherGlyph(
                                symbol: WeatherSymbol.name(
                                    for: hour.conditionCode,
                                    isNight: HeroText.isNight(String(hour.time.dropFirst(11).prefix(2)), sunrise: nil, sunset: nil)
                                ),
                                size: 20
                            )
                            Text(Units.temp(hour.temp))
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
                .padding(.vertical, 12)
                .background(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .fill(Duet.surfaceInset)
                )
            }

            HStack(alignment: .top) {
                fact("Pioggia", day.precipitationMm.map { Units.precip($0) } ?? "—")
                fact("Raffiche", maxGust.map { Units.windSpeed(fromMs: $0) } ?? "—")
                fact("Indice UV", HeroText.uv(day.uvIndexMax))
            }

            Button {
                HapticManager.light()
                onOpenDetail()
            } label: {
                Label("Ora per ora", systemImage: "chart.bar.xaxis")
                    .font(.subheadline.weight(.semibold))
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
        }
    }

    private func fact(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.footnote)
                .foregroundStyle(.secondary)
            Text(value)
                .font(.headline)
                .monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Barra

/// L'escursione del giorno sulla scala della settimana.
///
/// Il gradiente va dal freddo al caldo **sulla scala della barra**, non dentro
/// la capsula: così un giorno freddo ha una capsula blu e uno caldo una
/// arancione, invece di sette capsule tutte uguali.
struct RangeBar: View {
    let low: Double?
    let high: Double?
    let scale: ClosedRange<Double>

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Duet.chip)

                if let low, let high, high >= low {
                    let span = max(scale.upperBound - scale.lowerBound, 1)
                    let start = (low - scale.lowerBound) / span * geo.size.width
                    let end = (high - scale.lowerBound) / span * geo.size.width

                    LinearGradient(
                        colors: [Color(uiColor: .systemTeal), .green, .yellow, .orange],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                    .frame(width: geo.size.width)
                    .mask(alignment: .leading) {
                        Capsule()
                            // Sotto i 6 pt la capsula non si vede: un giorno
                            // senza escursione resta comunque un segno.
                            .frame(width: max(end - start, 6))
                            .offset(x: start)
                    }
                }
            }
        }
        .frame(height: 6)
        .frame(maxWidth: .infinity)
        .accessibilityHidden(true)
    }
}

// MARK: - Testi

enum WeekText {
    /// Minima e massima della settimana, con un grado di margine ai lati
    /// perché la capsula più estrema non tocchi il bordo.
    static func scale(_ days: [DailyForecast]) -> ClosedRange<Double> {
        let lows = days.compactMap(\.tempMin)
        let highs = days.compactMap(\.tempMax)
        guard let lo = lows.min(), let hi = highs.max(), hi > lo else { return -5...40 }
        return (lo - 1)...(hi + 1)
    }

    /// Una frase sulla settimana, solo con quello che i dati dicono davvero:
    /// quanti giorni di pioggia probabile, il più caldo e il più freddo.
    static func summary(_ days: [DailyForecast]) -> String? {
        guard days.count >= 3 else { return nil }

        var frasi: [String] = []

        let piovosi = days.filter { ($0.precipitationProb ?? 0) >= 50 }
        switch piovosi.count {
        case 0: frasi.append("Settimana asciutta")
        case 1: frasi.append("Pioggia probabile \(nomeGiorno(piovosi[0].date))")
        case days.count: frasi.append("Pioggia probabile tutti i giorni")
        default: frasi.append("Pioggia probabile in \(piovosi.count) giorni su \(days.count)")
        }

        if let caldo = days.max(by: { ($0.tempMax ?? -99) < ($1.tempMax ?? -99) }), let hi = caldo.tempMax,
           let freddo = days.min(by: { ($0.tempMin ?? 99) < ($1.tempMin ?? 99) }), let lo = freddo.tempMin {
            frasi.append("il giorno più caldo è \(nomeGiorno(caldo.date)) (\(Units.temp(hi))), il più freddo \(nomeGiorno(freddo.date)) (\(Units.temp(lo)))")
        }

        return frasi.joined(separator: "; ") + "."
    }

    /// «oggi» o «sabato»: le frasi sono scritte in modo che il giorno non
    /// chieda mai un articolo.
    private static func nomeGiorno(_ date: String) -> String {
        let etichetta = DailyRowsView.dayLabel(date)
        if etichetta == "Oggi" { return "oggi" }

        let parts = date.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return etichetta.lowercased() }
        var components = DateComponents()
        components.year = parts[0]
        components.month = parts[1]
        components.day = parts[2]
        guard let giorno = Calendar.current.date(from: components) else { return etichetta.lowercased() }

        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "it_IT")
        formatter.dateFormat = "EEEE"
        return formatter.string(from: giorno)
    }
}

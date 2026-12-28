import SwiftUI

// MARK: - Dettaglio orario, condiviso dalle tab

/// Che cosa aprire nel dettaglio orario: il giorno e la metrica.
///
/// Wrapper `Identifiable` per `.sheet(item:)`: la data va passata al foglio, e
/// chi arriva dalla striscia oraria vuole la temperatura, chi tocca la pioggia
/// di un giorno vuole i millimetri.
struct HourlyDetailTarget: Identifiable {
    let id: String // "yyyy-MM-dd"
    var metric: HourlyMetric = .temperature
}

extension View {
    /// Il foglio del dettaglio orario, identico da «Oggi» e da «Settimana».
    func hourlyDetailSheet(_ target: Binding<HourlyDetailTarget?>, forecast: ForecastResponse?, theme: WeatherTheme) -> some View {
        sheet(item: target) { target in
            HourlyDetailView(
                hourly: forecast?.hourly ?? [],
                daily: forecast?.daily,
                theme: theme,
                initialDate: target.id,
                initialMetric: target.metric
            )
            // Solo .large: due grafici impilati più la strip dei giorni
            // verrebbero tagliati a .medium.
            .presentationDetents([.large])
            .presentationDragIndicator(.visible)
        }
    }
}

// MARK: - Hero

/// La condizione in corso, senza card: il numero grande sta direttamente sul
/// fondo, come nelle app di sistema. Il glifo multicolore fa il lavoro che nel
/// ridisegno precedente faceva la tinta della pagina.
struct TodayHero: View {
    let current: ForecastCurrent
    let today: DailyForecast?
    let condition: SkyCondition
    /// Di notte il sole diventa luna: un sole pieno alle 23 fa sembrare
    /// sbagliata tutta la schermata.
    var isNight: Bool = false

    @ScaledMetric(relativeTo: .largeTitle) private var tempSize: CGFloat = 96
    @ScaledMetric(relativeTo: .largeTitle) private var glyphSize: CGFloat = 76

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .center) {
                Text(HeroText.temperature(current.temperature))
                    .font(.system(size: tempSize, weight: .thin))
                    .monospacedDigit()
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .contentTransition(.numericText())

                Spacer(minLength: 8)

                WeatherGlyph(
                    symbol: WeatherSymbol.name(for: current.conditionCode ?? condition.rawValue, isNight: isNight),
                    size: glyphSize
                )
            }

            Text(HeroText.conditionText(current, condition: condition))
                .font(.title2.weight(.semibold))

            let riepilogo = HeroText.summary(current: current, today: today)
            if !riepilogo.isEmpty {
                Text(riepilogo)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }

            Text(HeroText.narrative(current: current, condition: condition))
                .font(.body)
                .padding(.top, 4)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Allerta

/// Una riga sola per tutte le allerte: la più grave, con il conteggio.
/// Apre il foglio con l'elenco completo.
struct AlertSummaryRow: View {
    let alerts: [WeatherAlert]
    let onTap: () -> Void

    var body: some View {
        if let worst = AlertText.ordered(alerts).first, let titolo = AlertText.headline(alerts) {
            Button {
                HapticManager.light()
                onTap()
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: "exclamationmark.triangle.fill")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(.white)
                        .frame(width: 34, height: 34)
                        .background(Circle().fill(AlertCardView.severityColor(worst.severity)))

                    VStack(alignment: .leading, spacing: 2) {
                        Text(titolo)
                            .font(.headline)
                            .lineLimit(2)
                            .multilineTextAlignment(.leading)
                        let dettaglio = AlertText.detail(worst)
                        if !dettaglio.isEmpty {
                            Text(dettaglio)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    }

                    Spacer(minLength: 4)

                    Image(systemName: "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                }
                .padding(.vertical, 14)
                .padding(.horizontal, 16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    RoundedRectangle(cornerRadius: Duet.rCard, style: .continuous)
                        .fill(AlertCardView.severityTint(worst.severity))
                )
                .foregroundStyle(.primary)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Apre l'elenco delle allerte")
        }
    }
}

// MARK: - Nowcast

/// La pioggia minuto per minuto. Compare solo quando c'è qualcosa da dire
/// (`HeroText.nowcastLine`), ed è la seconda cosa della schermata dopo le
/// allerte: «Pioggia fra 25 minuti» è il dato più urgente che l'app conosca.
struct NowcastCard: View {
    let nextHour: ForecastNextHour
    let headline: String

    /// Sotto 1 mm/h la scala non scende: con una pioviggine di 0,2 mm/h le
    /// barre riempirebbero il grafico come un nubifragio.
    private static let scaleFloor: Double = 1

    private var slots: [HeroText.MinuteSlot] {
        Array(HeroText.upcomingMinutes(nextHour).prefix(60))
    }

    var body: some View {
        MeteoCard {
            VStack(alignment: .leading, spacing: 10) {
                Label {
                    Text(headline).font(.headline)
                } icon: {
                    Image(systemName: "umbrella.fill").foregroundStyle(Duet.rainBar)
                }

                if let detail = HeroText.nowcastDetail(nextHour) {
                    Text(detail)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }

                bars
                    .frame(height: 56)
                    .padding(.top, 4)

                HStack {
                    Text("Ora")
                    Spacer()
                    Text("15'")
                    Spacer()
                    Text("30'")
                    Spacer()
                    Text("45'")
                    Spacer()
                    Text("60'")
                }
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(headline)
        .accessibilityValue(HeroText.nowcastDetail(nextHour) ?? "")
    }

    private var bars: some View {
        let massimo = max(Self.scaleFloor, slots.map(\.intensity).max() ?? 0)
        return GeometryReader { geo in
            HStack(alignment: .bottom, spacing: 2) {
                ForEach(slots, id: \.offset) { slot in
                    Capsule()
                        .fill(slot.isWet ? Duet.rainBar : Duet.chip)
                        .frame(height: slot.isWet
                            ? max(6, geo.size.height * min(slot.intensity / massimo, 1))
                            : 3)
                }
            }
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
    }
}

// MARK: - Prossime ore

/// La card delle prossime ore: la curva da trascinare, con «Dettaglio» che
/// apre il foglio orario sulla temperatura.
struct HourlyCurveCard: View {
    let hours: [HourlyForecast]
    let accent: Color
    var sunrise: String? = nil
    var sunset: String? = nil
    @Binding var scrubIndex: Int
    let onOpenDetail: () -> Void

    var body: some View {
        MeteoCard(padding: 0) {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    CardCaption(text: "Prossime ore", symbol: "clock")
                    Spacer()
                    Button("Dettaglio", action: onOpenDetail)
                        .font(.subheadline.weight(.medium))
                }
                .padding(.horizontal, 16)
                .padding(.top, 12)
                .padding(.bottom, 10)

                Divider().padding(.leading, 16)

                HourlySparklineView(
                    hours: hours,
                    accent: accent,
                    sunrise: sunrise,
                    sunset: sunset,
                    scrubIndex: $scrubIndex
                )
                .padding(.horizontal, 16)
                .padding(.top, 14)
                .padding(.bottom, 12)
            }
        }
    }
}

// MARK: - Sole e luna

/// Alba e tramonto del sole e della luna, in una card a tutta larghezza.
///
/// Era una tessera «Tramonto» con l'alba nella nota; con la luna i valori
/// diventano quattro più la fase, e in mezza larghezza sarebbero stati una
/// riga di numeri senza etichette. Sole a sinistra, luna a destra: la stessa
/// domanda — quando sorge, quando tramonta — letta per i due astri.
struct SunMoonCard: View {
    let astronomy: AstronomyData

    private struct Row: Identifiable {
        let id: String
        let time: String?
        let symbol: String
    }

    private var sunrise: String? { HeroText.hour(astronomy.sunrise) }
    private var sunset: String? { HeroText.hour(astronomy.sunset) }
    private var moonrise: String? { HeroText.hour(astronomy.moonrise) }
    private var moonset: String? { HeroText.hour(astronomy.moonset) }
    private var phase: (label: String, symbol: String)? { HeroText.moonPhase(astronomy.moonPhase) }

    var body: some View {
        MeteoCard {
            VStack(alignment: .leading, spacing: 14) {
                CardCaption(text: "Sole e luna", symbol: "sun.horizon")

                HStack(alignment: .top, spacing: 16) {
                    column(
                        title: "Sole",
                        symbol: "sun.max.fill",
                        rows: [
                            Row(id: "Alba", time: sunrise, symbol: "sunrise.fill"),
                            Row(id: "Tramonto", time: sunset, symbol: "sunset.fill"),
                        ],
                        note: HeroText.daylight(sunrise: sunrise, sunset: sunset)
                    )

                    Divider()

                    column(
                        title: phase?.label ?? "Luna",
                        symbol: phase?.symbol ?? "moon.fill",
                        rows: [
                            Row(id: "Sorge", time: moonrise, symbol: "moonrise.fill"),
                            Row(id: "Tramonta", time: moonset, symbol: "moonset.fill"),
                        ],
                        note: astronomy.moonIllumination.map { "Illuminata al \($0)%" }
                    )
                }
            }
        }
    }

    private func column(
        title: String,
        symbol: String,
        rows: [Row],
        note: String?
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label {
                Text(title).font(.headline)
            } icon: {
                WeatherGlyph(symbol: symbol, size: 18)
            }

            ForEach(rows) { row in
                HStack(spacing: 8) {
                    Image(systemName: row.symbol)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(width: 22)
                    Text(row.id)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    Spacer(minLength: 4)
                    // Un giorno senza levata di luna esiste: «—» invece di un
                    // orario inventato o di una riga che sparisce.
                    Text(row.time ?? "—")
                        .font(.title3.weight(.semibold))
                        .monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }

            if let note {
                Text(note)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Tessere

/// Una tessera della griglia 2×3: etichetta, valore grande, una riga di
/// lettura. Toccandola si apre il dettaglio orario sulla stessa metrica,
/// quando ne esiste una.
struct MetricTile<Accessory: View>: View {
    let title: String
    let symbol: String
    let value: String
    var unit: String? = nil
    let note: String
    var action: (() -> Void)? = nil
    @ViewBuilder var accessory: () -> Accessory

    var body: some View {
        Group {
            if let action {
                Button {
                    HapticManager.light()
                    action()
                } label: { content }
                .buttonStyle(.plain)
            } else {
                content
            }
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 6) {
            CardCaption(text: title, symbol: symbol)

            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(value)
                    .font(.title.weight(.semibold))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if let unit {
                    Text(unit)
                        .font(.headline)
                        .foregroundStyle(.secondary)
                }
            }

            accessory()

            Spacer(minLength: 0)

            Text(note)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 150, alignment: .topLeading)
        .background(
            RoundedRectangle(cornerRadius: Duet.rPanel, style: .continuous)
                .fill(Duet.surface)
        )
        .contentShape(RoundedRectangle(cornerRadius: Duet.rPanel, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

extension MetricTile where Accessory == EmptyView {
    init(title: String, symbol: String, value: String, unit: String? = nil, note: String, action: (() -> Void)? = nil) {
        self.init(title: title, symbol: symbol, value: value, unit: unit, note: note, action: action) { EmptyView() }
    }
}

/// La scala verde → viola di UV e qualità dell'aria, con il punto sul valore.
/// È una legenda di dati, non una decorazione: i colori sono quelli delle
/// fasce, nello stesso ordine.
struct ScaleBar: View {
    /// 0…1
    let ratio: Double

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule()
                    .fill(LinearGradient(
                        colors: [.green, .yellow, .orange, .red, .purple],
                        startPoint: .leading,
                        endPoint: .trailing
                    ))
                    .frame(height: 5)

                Circle()
                    .fill(.white)
                    .frame(width: 10, height: 10)
                    .shadow(color: .black.opacity(0.3), radius: 1.5, y: 0.5)
                    .offset(x: max(0, min(1, ratio)) * (geo.size.width - 10))
            }
            .frame(maxHeight: .infinity)
        }
        .frame(height: 12)
        .accessibilityHidden(true)
    }
}

// MARK: - Fonti

/// La riga in fondo a «Oggi»: quanto le fonti sono d'accordo.
///
/// È metadato, non previsione, quindi sta in fondo — ma resta in chiaro:
/// l'indice di consenso è l'unica informazione che solo un aggregatore
/// possiede.
struct SourcesSummaryRow: View {
    let sources: [String]
    let confidence: ConfidenceIndex?

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.body.weight(.semibold))
                .foregroundStyle(color)
                .frame(width: 36, height: 36)
                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(color.opacity(0.16)))

            VStack(alignment: .leading, spacing: 2) {
                Text(confidence.map { SourcesSectionView.levelHeadline($0.level) } ?? "\(sources.count) fonti attive")
                    .font(.headline)
                Text(detail)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }

            Spacer(minLength: 4)

            Image(systemName: "chevron.right")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
        .padding(.vertical, 14)
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: Duet.rPanel, style: .continuous)
                .fill(Duet.surface)
        )
        .contentShape(Rectangle())
    }

    private var symbol: String {
        switch confidence?.level {
        case "high": return "checkmark"
        case "medium": return "equal"
        case nil: return "antenna.radiowaves.left.and.right"
        default: return "exclamationmark"
        }
    }

    private var color: Color {
        confidence.map { SourcesSectionView.levelColor($0.level) } ?? Duet.dataBlue
    }

    private var detail: String {
        var parti = ["\(sources.count) font\(sources.count == 1 ? "e" : "i")"]
        if let confidence {
            parti.append("affidabilità \(confidence.score)/100")
        }
        return parti.joined(separator: " · ")
    }
}

/// La pagina delle fonti, aperta dalla riga in fondo a «Oggi».
struct SourcesDetailView: View {
    let sources: [String]
    let confidence: ConfidenceIndex?
    /// Dove le fonti divergono, scritto da Claude.
    var explanation: String? = nil

    var body: some View {
        List {
            if let confidence {
                Section {
                    LabeledContent(SourcesSectionView.levelHeadline(confidence.level)) {
                        Text("\(confidence.score)/100").monospacedDigit()
                    }
                    if let range = SourcesSectionView.temperatureRange(confidence) {
                        Text(range).foregroundStyle(.secondary)
                    }
                } header: {
                    Text("Concordanza")
                } footer: {
                    Text("Il punteggio misura quanto le fonti sono d'accordo sulla stessa previsione. Un punteggio senza il suo intervallo è un voto, non una misura.")
                }
            }

            if let explanation {
                Section {
                    Text(explanation)
                } header: {
                    Text("Che cosa significa")
                } footer: {
                    Text("Testo scritto da Claude.")
                }
            }

            Section("Usate in questa previsione") {
                ForEach(sources, id: \.self) { source in
                    Label {
                        Text(SourceStyle.name(for: source))
                    } icon: {
                        Circle()
                            .fill(SourceStyle.color(for: source))
                            .frame(width: 10, height: 10)
                    }
                }
            }

            Section {
                NavigationLink("Gestisci le fonti") {
                    SourcesView()
                }
            }
        }
        .navigationTitle("Fonti dati")
        .navigationBarTitleDisplayMode(.inline)
    }
}

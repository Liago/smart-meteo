import SwiftUI

/// La curva delle prossime ore, da trascinare.
///
/// Il numero grande in cima non è la temperatura di adesso, è quella dell'ora
/// che il dito sta toccando, e cambia mentre scorre. Un grafico che si può solo
/// guardare costringe a stimare i valori dall'altezza della curva, che è
/// esattamente ciò che un grafico dovrebbe risparmiare.
///
/// Nata col ridisegno di settembre, nel revamp ha sostituito per qualche giorno
/// una striscia di colonne (ora, icona, gradi) ed è tornata su richiesta: la
/// curva fa vedere la **forma** della giornata — quando scende, di quanto —
/// che sette colonne di numeri obbligano a ricostruire a mente. Del nuovo
/// linguaggio prende gli stili di testo, i colori adattivi e il glifo dell'ora
/// selezionata.
struct HourlySparklineView: View {
    /// Ridisegna quando cambiano le unità: le funzioni di formattazione
    /// leggono `UnitPrefs.shared` ma non possono osservarlo.
    @ObservedObject private var units = UnitPrefs.shared
    let hours: [HourlyForecast]
    let accent: Color
    /// Alba e tramonto «HH:mm» di oggi, per il glifo notturno.
    var sunrise: String? = nil
    var sunset: String? = nil
    @Binding var scrubIndex: Int

    private let chartHeight: CGFloat = 118

    private var selected: HourlyForecast? {
        guard hours.indices.contains(scrubIndex) else { return hours.first }
        return hours[scrubIndex]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            readout
            chart
        }
    }

    // MARK: - Lettura

    private var readout: some View {
        HStack(alignment: .center, spacing: 10) {
            if let selected {
                WeatherGlyph(
                    symbol: WeatherSymbol.name(
                        for: selected.conditionCode,
                        isNight: HeroText.isNight(Self.hourOnly(selected.time), sunrise: sunrise, sunset: sunset)
                    ),
                    size: 26
                )
            }

            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(Self.formatTemp(selected?.temp))
                        .font(.title.weight(.semibold))
                        .monospacedDigit()
                        .contentTransition(.numericText())

                    Text(hourLabel(for: scrubIndex))
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(accent)
                }

                if !detailLine.isEmpty {
                    Text(detailLine)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(hourLabel(for: scrubIndex)): \(Self.formatTemp(selected?.temp)), \(detailLine)")
        .accessibilityHint("Trascina sul grafico per cambiare ora")
    }

    private var detailLine: String {
        guard let selected else { return "" }
        var parti: [String] = []
        if let prob = selected.precipitationProb {
            parti.append("pioggia \(Int(prob.rounded()))%")
        }
        if let wind = selected.windSpeed {
            parti.append("vento \(Units.windSpeed(fromMs: wind))")
        }
        return parti.joined(separator: " · ")
    }

    // MARK: - Grafico

    private var chart: some View {
        GeometryReader { geo in
            let points = Self.points(for: hours, in: geo.size)

            ZStack(alignment: .topLeading) {
                if points.count > 1 {
                    // Riempimento sotto la curva: dà volume senza aggiungere
                    // un secondo colore.
                    Path { path in
                        path.move(to: CGPoint(x: points[0].x, y: geo.size.height))
                        path.addLine(to: points[0])
                        path.appendSmoothCurve(through: points)
                        path.addLine(to: CGPoint(x: points[points.count - 1].x, y: geo.size.height))
                        path.closeSubpath()
                    }
                    .fill(
                        LinearGradient(
                            colors: [accent.opacity(0.24), accent.opacity(0)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )

                    Path.smoothCurve(through: points)
                        .stroke(accent, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))

                    if points.indices.contains(scrubIndex) {
                        let p = points[scrubIndex]

                        // Guida tratteggiata: lega il pallino all'etichetta
                        // oraria in basso, che altrimenti andrebbe cercata.
                        Path { path in
                            path.move(to: CGPoint(x: p.x, y: 0))
                            path.addLine(to: CGPoint(x: p.x, y: geo.size.height))
                        }
                        .stroke(accent.opacity(0.45), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))

                        Circle()
                            .fill(Duet.surface)
                            .overlay(Circle().strokeBorder(accent, lineWidth: 3))
                            .frame(width: 13, height: 13)
                            .position(p)
                    }
                }
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        scrub(to: value.location.x, width: geo.size.width)
                    }
            )
        }
        .frame(height: chartHeight)
        .overlay(alignment: .bottom) {
            hourAxis
                .offset(y: 20)
        }
        .padding(.bottom, 22)
        .accessibilityHidden(true)
    }

    /// Etichette ogni tre ore: una per ora sarebbe illeggibile a questa
    /// larghezza, e il pallino dice comunque dove siamo.
    private var hourAxis: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                ForEach(Array(hours.enumerated()), id: \.offset) { index, hour in
                    if index % 3 == 0 {
                        Text(index == 0 ? "Ora" : Self.hourText(hour.time))
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .monospacedDigit()
                            .position(
                                x: Self.labelX(for: index, count: hours.count, width: geo.size.width),
                                y: 7
                            )
                    }
                }
            }
        }
        .frame(height: 14)
    }

    // MARK: - Scrubbing

    private func scrub(to x: CGFloat, width: CGFloat) {
        guard hours.count > 1, width > 0 else { return }
        let ratio = min(max(x / width, 0), 1)
        let index = Int((ratio * CGFloat(hours.count - 1)).rounded())
        guard index != scrubIndex else { return }
        HapticManager.selection()
        scrubIndex = index
    }

    private func hourLabel(for index: Int) -> String {
        guard index != 0 else { return "adesso" }
        guard hours.indices.contains(index) else { return "" }
        return "alle \(Self.hourText(hours[index].time))"
    }

    // MARK: - Geometria

    /// `x` di un indice, con i punti distribuiti su tutta la larghezza.
    static func x(for index: Int, count: Int, width: CGFloat) -> CGFloat {
        guard count > 1 else { return width / 2 }
        return width * CGFloat(index) / CGFloat(count - 1)
    }

    /// Come `x`, ma con l'etichetta tenuta dentro i bordi: «Ora» centrata sul
    /// primo punto uscirebbe a sinistra per metà.
    static func labelX(for index: Int, count: Int, width: CGFloat) -> CGFloat {
        min(max(x(for: index, count: count, width: width), 14), width - 18)
    }

    static func points(for hours: [HourlyForecast], in size: CGSize) -> [CGPoint] {
        guard hours.count > 1 else { return [] }

        let temps = hours.map(\.temp)
        let lo = temps.min() ?? 0
        let hi = temps.max() ?? 1
        // Una giornata piatta non deve diventare una riga schiacciata contro il
        // bordo: con un intervallo nullo la curva si centra.
        let span = max(hi - lo, 1)
        let top: CGFloat = 10
        let usable = max(size.height - top - 10, 1)

        return hours.enumerated().map { index, hour in
            let ratio = (hour.temp - lo) / span
            return CGPoint(
                x: x(for: index, count: hours.count, width: size.width),
                y: top + usable * (1 - ratio)
            )
        }
    }

    // MARK: - Formattazione

    /// L'ora si legge dai caratteri della chiave locale, mai con un parser ISO:
    /// il backend manda già l'ora della località, e interpretarla come data la
    /// sposterebbe nel fuso del telefono.
    static func hourText(_ slot: String) -> String {
        guard slot.count >= 16 else { return slot }
        let start = slot.index(slot.startIndex, offsetBy: 11)
        let end = slot.index(slot.startIndex, offsetBy: 16)
        return String(slot[start..<end])
    }

    /// Solo l'ora, «HH», per il confronto con alba e tramonto.
    static func hourOnly(_ slot: String) -> String {
        String(slot.dropFirst(11).prefix(2))
    }

    static func formatTemp(_ value: Double?) -> String {
        Units.temp(value)
    }
}

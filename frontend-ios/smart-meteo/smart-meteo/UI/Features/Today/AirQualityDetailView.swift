import SwiftUI

// MARK: - Registro degli inquinanti

/// Gli inquinanti che il backend manda in `current.air_quality`, con le soglie
/// delle linee guida OMS 2021.
///
/// Il registro è uno solo: lo leggono il foglio qui sotto e la frase di sintesi
/// di `WeatherDescriptionEngine.generateAirQualityDescription`, che prima
/// teneva le stesse soglie in una tabella locale. Due copie delle stesse
/// soglie sono il modo in cui il foglio dice «elevato» mentre la frase sopra
/// dice «nella norma».
enum AirPollutant: String, CaseIterable, Identifiable {
    case pm25, pm10, no2, o3, co, so2

    var id: String { rawValue }

    /// La sigla, come la si legge sui bollettini.
    var label: String {
        switch self {
        case .pm25: return "PM2.5"
        case .pm10: return "PM10"
        case .no2: return "NO₂"
        case .o3: return "O₃"
        case .co: return "CO"
        case .so2: return "SO₂"
        }
    }

    /// Il nome per esteso: la sigla da sola dice qualcosa solo a chi la sa già.
    var name: String {
        switch self {
        case .pm25: return "Particolato fine"
        case .pm10: return "Particolato grossolano"
        case .no2: return "Biossido di azoto"
        case .o3: return "Ozono"
        case .co: return "Monossido di carbonio"
        case .so2: return "Biossido di zolfo"
        }
    }

    /// Da dove viene, di solito.
    var origin: String {
        switch self {
        case .pm25: return "Traffico, riscaldamento, combustioni"
        case .pm10: return "Polveri, cantieri, usura di freni e pneumatici"
        case .no2: return "Soprattutto traffico urbano"
        case .o3: return "Si forma col sole, nelle giornate calde"
        case .co: return "Combustioni incomplete, traffico"
        case .so2: return "Industria e combustibili con zolfo"
        }
    }

    /// Sopra questa soglia il valore è «elevato» (µg/m³).
    var elevated: Double {
        switch self {
        case .pm25: return 15
        case .pm10: return 45
        case .no2: return 25
        case .o3: return 100
        case .co: return 4000
        case .so2: return 40
        }
    }

    /// Sopra questa il valore è «alto» (µg/m³).
    var high: Double {
        switch self {
        case .pm25: return 35
        case .pm10: return 75
        case .no2: return 50
        case .o3: return 160
        case .co: return 10000
        case .so2: return 125
        }
    }

    /// La frase contestuale della sintesi, dove ce n'è una.
    var hint: String? {
        switch self {
        case .pm25: return "Particolato fine elevato, possibile causa traffico o riscaldamento."
        case .pm10: return "Particolato grossolano elevato, possibile causa polveri o cantieri."
        case .no2: return "Biossido di azoto elevato, probabilmente da traffico urbano."
        case .o3: return "Ozono elevato, tipico delle giornate calde e soleggiate."
        case .co, .so2: return nil
        }
    }

    func value(in detail: AirQualityDetail) -> Double? {
        switch self {
        case .pm25: return detail.pm25
        case .pm10: return detail.pm10
        case .no2: return detail.no2
        case .o3: return detail.o3
        case .co: return detail.co
        case .so2: return detail.so2
        }
    }

    enum Level {
        case good, elevated, high

        var label: String {
            switch self {
            case .good: return "Nella norma"
            case .elevated: return "Elevato"
            case .high: return "Alto"
            }
        }

        var color: Color {
            switch self {
            case .good: return Duet.greenInk
            case .elevated: return Duet.yellow
            case .high: return Duet.orangeRed
            }
        }
    }

    func level(_ value: Double) -> Level {
        if value > high { return .high }
        if value > elevated { return .elevated }
        return .good
    }
}

// MARK: - Foglio

/// Il dettaglio della qualità dell'aria, aperto dalla tessera di «Oggi».
///
/// In cima l'indice e la frase di sintesi; sotto un inquinante per riga, con il
/// nome per esteso, da dove viene, il valore e una barra che arriva alla soglia
/// «alto» dell'OMS. La barra dice quanto manca alla soglia, che è la domanda
/// vera: «32 µg/m³» da solo non dice se è tanto.
struct AirQualityDetailView: View {
    let current: ForecastCurrent
    /// La spiegazione di Claude, quando c'è.
    var explanation: String? = nil

    @Environment(\.dismiss) private var dismiss

    private var detail: AirQualityDetail? { current.airQuality }
    private var index: (value: String, label: String, ratio: Double, note: String)? { HeroText.air(current) }

    var body: some View {
        NavigationStack {
            List {
                if let index {
                    Section {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text(index.value)
                                    .font(.system(size: 52, weight: .semibold))
                                    .monospacedDigit()
                                Text(index.label)
                                    .font(.title3.weight(.semibold))
                                    .foregroundStyle(.secondary)
                            }
                            ScaleBar(ratio: index.ratio)
                            Text(index.note)
                                .font(.footnote)
                                .foregroundStyle(.secondary)

                            if let detail {
                                Text(WeatherDescriptionEngine.generateAirQualityDescription(airQuality: detail))
                                    .font(.body)
                                    .padding(.top, 4)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .padding(.vertical, 6)
                        .accessibilityElement(children: .combine)
                    }
                }

                if let explanation {
                    Section {
                        Text(explanation)
                    } header: {
                        Text("Che aria si respira")
                    } footer: {
                        Text("Testo scritto da Claude. Non sostituisce il parere di un medico.")
                    }
                }

                if let detail {
                    let presenti = AirPollutant.allCases.filter { $0.value(in: detail) != nil }
                    if presenti.isEmpty {
                        Section {
                            Text("Le fonti non hanno mandato i valori dei singoli inquinanti per questa località.")
                                .foregroundStyle(.secondary)
                        }
                    } else {
                        Section {
                            ForEach(presenti) { pollutant in
                                if let value = pollutant.value(in: detail) {
                                    PollutantRow(pollutant: pollutant, value: value)
                                }
                            }
                        } header: {
                            Text("Inquinanti")
                        } footer: {
                            Text("Valori in µg/m³. La barra arriva alla soglia «alto» delle linee guida OMS 2021, la tacca segna la soglia «elevato».")
                        }
                    }
                } else {
                    Section {
                        Text("Il dettaglio degli inquinanti non è disponibile per questa località.")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .listStyle(.insetGrouped)
            .navigationTitle("Qualità dell'aria")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                    }
                    .accessibilityLabel("Chiudi")
                }
            }
        }
    }
}

private struct PollutantRow: View {
    let pollutant: AirPollutant
    let value: Double

    private var level: AirPollutant.Level { pollutant.level(value) }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(pollutant.label).font(.headline)
                        Text(pollutant.name)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    Text(pollutant.origin)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(Self.format(value))
                        .font(.title3.weight(.semibold))
                        .monospacedDigit()
                    Text(level.label)
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(level.color)
                }
            }

            ThresholdBar(
                ratio: value / pollutant.high,
                elevatedRatio: pollutant.elevated / pollutant.high,
                color: level.color
            )
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(pollutant.name), \(Self.format(value)) microgrammi per metro cubo, \(level.label.lowercased())")
    }

    /// Una cifra decimale sotto 10, intero sopra: «4,2» e «32».
    static func format(_ value: Double) -> String {
        value >= 10
            ? "\(Int(value.rounded()))"
            : Units.number(value, decimals: 1)
    }
}

/// La barra verso la soglia «alto», con una tacca sulla soglia «elevato».
private struct ThresholdBar: View {
    let ratio: Double
    let elevatedRatio: Double
    let color: Color

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Duet.chip)

                Capsule()
                    .fill(color)
                    .frame(width: max(6, geo.size.width * min(max(ratio, 0), 1)))

                Rectangle()
                    .fill(Duet.hairline)
                    .frame(width: 2, height: 10)
                    .offset(x: geo.size.width * elevatedRatio - 1)
            }
        }
        .frame(height: 6)
        .accessibilityHidden(true)
    }
}

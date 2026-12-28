import SwiftUI

/// La giornata raccontata, nella tab «Oggi». Un tocco apre le 48 ore.
struct BriefingCard: View {
    let briefing: Briefing

    var body: some View {
        NavigationLink {
            BriefingDetailView(briefing: briefing)
        } label: {
            MeteoCard {
                VStack(alignment: .leading, spacing: 8) {
                    CardCaption(text: "La giornata", symbol: "text.alignleft")
                    Text(briefing.title)
                        .font(.headline)
                    Text(briefing.day)
                        .font(.body)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 4) {
                        Text("Prossime 48 ore")
                        Image(systemName: "chevron.right").imageScale(.small)
                    }
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.tint)
                    .padding(.top, 2)
                }
                .multilineTextAlignment(.leading)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Apre la previsione descrittiva delle prossime 48 ore")
    }
}

/// Lo spazio della scheda mentre il testo arriva: senza, la pagina salterebbe
/// sotto il dito di chi sta già scorrendo.
struct BriefingPlaceholder: View {
    var body: some View {
        MeteoCard {
            VStack(alignment: .leading, spacing: 8) {
                CardCaption(text: "La giornata", symbol: "text.alignleft")
                Text("Titolo della giornata").font(.headline)
                Text("Il racconto della giornata in arrivo, su due o tre righe di testo, come quello che comparirà qui.")
                    .font(.body)
            }
        }
        .redacted(reason: .placeholder)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Racconto della giornata in caricamento")
    }
}

/// La previsione descrittiva delle prossime 48 ore, con quanto fidarsi.
struct BriefingDetailView: View {
    let briefing: Briefing

    @ObservedObject private var units = UnitPrefs.shared

    var body: some View {
        List {
            Section("Quanto fidarsi") {
                Text(briefing.reliability)
            }

            Section {
                ForEach(briefing.periods) { period in
                    BriefingPeriodRow(period: period)
                }
            } header: {
                Text("Prossime 48 ore")
            } footer: {
                Text("La fiducia scende se gli scenari del modello si allargano, se la pioggia è in bilico, se ci sono temporali o se le fonti non concordano.")
            }

            if let comparison = briefing.comparison {
                Section {
                    Text(comparison)
                    if let normal = briefing.normal {
                        LabeledContent(
                            "Media \(normal.period)",
                            value: "\(Units.temp(normal.tempMin)) / \(Units.temp(normal.tempMax))"
                        )
                    }
                } header: {
                    Text("Rispetto al solito")
                } footer: {
                    Text("Minima e massima medie nei giorni intorno a questa data, dalla rianalisi ERA5.")
                }
            }

            Section {
            } footer: {
                Text(note)
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle(briefing.title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private var note: String {
        var text = "Testi scritti da Claude, un'intelligenza artificiale, a partire dai dati di Smart Meteo. Possono contenere errori: per le allerte vale il bollettino ufficiale."
        if units.temperature != .celsius || units.wind != .kmh || units.snow != .centimeters {
            text += " I testi usano sempre °C, km/h e mm."
        }
        return text
    }
}

private struct BriefingPeriodRow: View {
    let period: BriefingPeriod

    @ObservedObject private var units = UnitPrefs.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(period.label).font(.headline)
                Spacer(minLength: 8)
                Text("Fiducia \(period.confidence)")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(BriefingText.color(period.confidence))
            }
            Text(BriefingText.numbers(period))
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .monospacedDigit()
            Text(period.text)
                .fixedSize(horizontal: false, vertical: true)
            if let reasons = BriefingText.reasons(period) {
                Text(reasons)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

enum BriefingText {
    /// Sotto questa soglia le raffiche non cambiano i programmi di nessuno.
    static let notableGust: Double = 40

    static func numbers(_ period: BriefingPeriod) -> String {
        var parts = ["\(Units.temp(period.tempMin)) / \(Units.temp(period.tempMax))"]
        if let prob = period.precipitationProb {
            parts.append("pioggia \(Int(prob.rounded()))%")
        }
        if let gust = period.gustKmh, gust >= notableGust {
            parts.append("raffiche \(Int(Units.wind(fromKmh: gust).rounded())) \(Units.windSymbol)")
        }
        return parts.joined(separator: " · ")
    }

    static func reasons(_ period: BriefingPeriod) -> String? {
        guard !period.reasons.isEmpty else { return nil }
        let text = period.reasons.joined(separator: "; ")
        return text.prefix(1).uppercased() + text.dropFirst() + "."
    }

    static func color(_ confidence: String) -> Color {
        switch confidence {
        case "alta": return Duet.greenInk
        case "media": return Duet.yellow
        default: return Duet.orangeRed
        }
    }
}

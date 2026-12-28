import SwiftUI

/// L'elenco delle allerte attive, in un foglio.
///
/// L'icona colorata a sinistra di ogni card fa capire la gravità **prima** di
/// leggere: in un elenco di tre allerte, sapere quale guardare per prima conta
/// più del testo di ognuna. In fondo, il collegamento agli avvisi personali —
/// chi apre questo foglio sta pensando proprio a questo.
struct WeatherAlertsView: View {
    let alerts: [WeatherAlert]

    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var briefingStore = BriefingStore.shared
    @State private var expandedAlertId: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    if alerts.isEmpty {
                        ContentUnavailableView(
                            "Nessuna allerta attiva",
                            systemImage: "checkmark.shield",
                            description: Text("Le allerte arrivano dalla protezione civile e dai provider meteo, e compaiono qui appena vengono emesse.")
                        )
                        .padding(.top, 40)
                    } else {
                        ForEach(AlertText.ordered(alerts)) { alert in
                            AlertCardView(
                                alert: alert,
                                isExpanded: expandedAlertId == alert.id,
                                explained: briefingStore.alert(alert.id),
                                onTap: {
                                    HapticManager.light()
                                    withAnimation(Duet.section) {
                                        expandedAlertId = expandedAlertId == alert.id ? nil : alert.id
                                    }
                                }
                            )
                        }
                    }

                    NavigationLink {
                        AlertRulesView()
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "bell.badge.fill")
                                .font(.body.weight(.semibold))
                                .foregroundStyle(.tint)
                                .frame(width: 40, height: 40)
                                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(.tint.opacity(0.12)))

                            VStack(alignment: .leading, spacing: 2) {
                                Text("Avvisi personali").font(.headline)
                                Text("Le tue soglie su gelo, raffiche, pioggia")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }

                            Spacer(minLength: 4)

                            Image(systemName: "chevron.right")
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                        .padding(14)
                        .background(
                            RoundedRectangle(cornerRadius: Duet.rPanel, style: .continuous)
                                .fill(Duet.surface)
                        )
                    }
                    .buttonStyle(.plain)
                }
                .padding(16)
            }
            .background(Duet.page)
            .navigationTitle("Allerte")
            .navigationSubtitle(alerts.isEmpty ? "" : "\(alerts.count) attiv\(alerts.count == 1 ? "a" : "e")")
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

// MARK: - Card

struct AlertCardView: View {
    let alert: WeatherAlert
    let isExpanded: Bool
    /// La spiegazione di Claude. Sta sopra il bollettino e non lo sostituisce.
    var explained: BriefingAlert? = nil
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) {
                    Image(systemName: Self.symbol(alert))
                        .font(.body.weight(.semibold))
                        .foregroundStyle(.white)
                        .frame(width: 40, height: 40)
                        .background(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .fill(Self.severityColor(alert.severity))
                        )

                    VStack(alignment: .leading, spacing: 1) {
                        Text(alert.severityLabel.uppercased())
                            .font(.footnote.weight(.semibold))
                            .tracking(0.3)
                            .foregroundStyle(Self.severityColor(alert.severity))
                        Text(Self.title(alert))
                            .font(.headline)
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Spacer(minLength: 4)

                    Image(systemName: "chevron.down")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .rotationEffect(.degrees(isExpanded ? 180 : 0))
                }

                if let headline = alert.headline, !headline.isEmpty, headline != Self.title(alert) {
                    Text(headline)
                        .font(.body.weight(.medium))
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if let explained {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(explained.explanation)
                        Text(explained.advice).fontWeight(.medium)
                        Text("In parole semplici, da Claude. Vale il bollettino ufficiale qui sotto.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .font(.subheadline)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                }

                facts

                if !alert.description.isEmpty, alert.description != Self.title(alert) {
                    Text(alert.description)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                        // Chiusa mostra tre righe: il bollettino della
                        // protezione civile è lungo, e un muro di testo in un
                        // elenco di allerte si salta invece di leggerlo.
                        .lineLimit(isExpanded ? nil : 3)
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: Duet.rPanel, style: .continuous)
                    .fill(Duet.surface)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint(isExpanded ? "Riduce il testo" : "Mostra il bollettino completo")
    }

    private var facts: some View {
        VStack(spacing: 8) {
            if let finestra = Self.window(alert) {
                fact("Quando", finestra.prefix(1).uppercased() + finestra.dropFirst())
            }
            if let area = alert.areaName, !area.isEmpty {
                fact("Zona", area)
            }
            if let fonte = alert.providerSource ?? alert.source ?? alert.eventSource {
                fact("Fonte", fonte)
            }
        }
        .padding(12)
        .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(Duet.surfaceInset)
        )
    }

    private func fact(_ label: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label).foregroundStyle(.secondary)
            Spacer(minLength: 8)
            Text(value)
                .fontWeight(.semibold)
                .multilineTextAlignment(.trailing)
        }
        .font(.subheadline)
    }

    // MARK: - Testi

    /// Il titolo: l'evento quando c'è, altrimenti la gravità.
    ///
    /// `event` è in inglese sui feed EUMETNET («Yellow Thunderstorm Warning»),
    /// ma è quello che descrive il fenomeno: meglio una parola inglese esatta
    /// di un'etichetta italiana generica.
    static func title(_ alert: WeatherAlert) -> String {
        if let event = alert.event, !event.isEmpty { return event }
        if !alert.description.isEmpty { return alert.description }
        return "Allerta \(alert.severityLabel.lowercased())"
    }

    /// «fino alle 22:00 di oggi», o la finestra intera quando non è in corso.
    static func window(_ alert: WeatherAlert, now: Date = Date()) -> String? {
        guard let fine = parse(alert.expireTime) else { return nil }

        let inizio = parse(alert.effectiveTime)
        if let inizio, inizio > now {
            return "dalle \(clock(inizio)) alle \(clock(fine))"
        }
        return "fino alle \(clock(fine))"
    }

    /// Il glifo dell'evento, quando il nome lo dice; altrimenti il triangolo.
    static func symbol(_ alert: WeatherAlert) -> String {
        let testo = (alert.event ?? alert.description).lowercased()
        if testo.contains("thunder") || testo.contains("temporal") { return "cloud.bolt.fill" }
        if testo.contains("rain") || testo.contains("piogg") || testo.contains("flood") || testo.contains("idro") { return "cloud.heavyrain.fill" }
        if testo.contains("wind") || testo.contains("vent") { return "wind" }
        if testo.contains("snow") || testo.contains("neve") || testo.contains("ice") || testo.contains("ghiacc") { return "snowflake" }
        if testo.contains("heat") || testo.contains("calor") || testo.contains("high temperature") { return "thermometer.sun.fill" }
        if testo.contains("fog") || testo.contains("nebbia") { return "cloud.fog.fill" }
        return "exclamationmark.triangle.fill"
    }

    private static func parse(_ iso: String) -> Date? {
        let conFrazioni = ISO8601DateFormatter()
        conFrazioni.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return conFrazioni.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
    }

    private static func clock(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "it_IT")
        f.dateFormat = "HH:mm"
        return f.string(from: date)
    }

    // MARK: - Colori

    /// Il colore della gravità, che fa anche da testo: valori scuriti per il
    /// chiaro e schiariti per lo scuro.
    static func severityColor(_ severity: String) -> Color {
        switch severity.lowercased() {
        case "extreme", "severe": return Duet.orangeRed
        case "moderate": return .adaptive(light: "B07800", dark: "FFC300")
        default: return .adaptive(light: "2F7D7D", dark: "5FD0D0")
        }
    }

    static func severityTint(_ severity: String) -> Color {
        switch severity.lowercased() {
        case "extreme", "severe": return Duet.tintOrange
        case "moderate": return Duet.tintYellow
        default: return Duet.tintTeal
        }
    }
}

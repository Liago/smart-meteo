import SwiftUI

/// La tab «Per te».
///
/// Le schede contestuali (neve, orto, fotovoltaico, cielo, attività, pollini,
/// mare) in una colonna sola, **dalla più urgente alla meno**: la prima è la
/// cosa che oggi conta di più per chi le ha accese. Erano una griglia a due
/// colonne dentro una sezione collassabile; in colonna ogni scheda ha spazio
/// per una frase intera, e al tocco si apre sulle righe di dettaglio del
/// pannello originale.
///
/// La regola resta doppia: una scheda compare solo se l'utente la vuole *e* se
/// il backend ha mandato il blocco. Quelle accese ma senza niente da dire sono
/// nominate in fondo, così la loro assenza è spiegata invece che misteriosa.
struct ForYouView: View {
    @ObservedObject private var units = UnitPrefs.shared
    @EnvironmentObject var appState: AppState

    @AppStorage(ForYouPrefs.enabledKey) private var enabledRaw: String = ForYouPrefs.defaultEnabledRaw
    @AppStorage(ForYouPrefs.orderKey) private var orderRaw: String = ForYouPrefs.defaultOrderRaw
    @AppStorage("smart-meteo-pv-kwp") private var plantKwp: Double = 0

    @State private var openCard: ForYouKey?
    @State private var isSettingsPresented = false

    private var forecast: ForecastResponse? {
        if case .success(let forecast) = appState.weatherState { return forecast }
        return nil
    }

    private var order: [ForYouKey] { ForYouPrefs.order(orderRaw) }
    private var enabled: Set<ForYouKey> { Set(ForYouPrefs.keys(enabledRaw)) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    if let forecast {
                        content(forecast)
                    } else {
                        ContentUnavailableView(
                            "Nessuna previsione",
                            systemImage: "sparkles",
                            description: Text("Le schede compaiono appena arriva la previsione della località.")
                        )
                        .padding(.top, 60)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
            }
            .background(Duet.page)
            .navigationTitle("Per te")
            .navigationSubtitle("In ordine di quanto contano oggi")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Modifica") {
                        HapticManager.light()
                        isSettingsPresented = true
                    }
                }
            }
        }
        .sheet(isPresented: $isSettingsPresented) {
            ForYouSettingsView()
        }
        .onChange(of: appState.currentLocationName) { _, _ in
            openCard = nil
        }
    }

    @ViewBuilder
    private func content(_ forecast: ForecastResponse) -> some View {
        let built = ForYouBuilder.cards(
            forecast: forecast,
            order: order,
            enabled: enabled,
            plantKwp: plantKwp > 0 ? plantKwp : nil
        )
        let cards = ForYouRelevance.rank(built, forecast: forecast, userOrder: order)
        let silenziose = order.filter { enabled.contains($0) && !cards.map(\.key).contains($0) }

        if cards.isEmpty {
            ContentUnavailableView {
                Label("Nessuna scheda adesso", systemImage: "sparkles")
            } description: {
                Text(enabled.isEmpty
                     ? "Accendi le schede che ti interessano: orto, fotovoltaico, cielo, mare e le altre."
                     : "Le schede accese oggi non hanno niente da dire per questa località.")
            } actions: {
                Button("Scegli le schede") { isSettingsPresented = true }
                    .buttonStyle(.borderedProminent)
            }
            .padding(.top, 40)
        } else {
            ForEach(cards) { card in
                ForYouCardView(
                    card: card,
                    isOpen: openCard == card.key,
                    onTap: {
                        HapticManager.light()
                        withAnimation(Duet.cardExpand) {
                            openCard = openCard == card.key ? nil : card.key
                        }
                    }
                )
            }
        }

        if !silenziose.isEmpty {
            Text("\(Self.list(silenziose.map(\.tag))) \(silenziose.count == 1 ? "non compare" : "non compaiono"): oggi qui non c'è niente da dire.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16)
                .padding(.top, 4)
        }
    }

    /// «Mare, neve e pollini»: i tag sono maiuscoli, nella frase solo il primo.
    static func list(_ names: [String]) -> String {
        guard let last = names.last else { return "" }
        guard names.count > 1 else { return last }
        let primi = names.dropLast().enumerated()
            .map { $0.offset == 0 ? $0.element : $0.element.lowercased() }
            .joined(separator: ", ")
        return "\(primi) e \(last.lowercased())"
    }
}

// MARK: - Scheda

struct ForYouCardView: View {
    let card: ForYouCard
    let isOpen: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 10) {
                    Image(systemName: card.key.symbol)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(card.key.tagColor)
                        .frame(width: 32, height: 32)
                        .background(
                            RoundedRectangle(cornerRadius: 9, style: .continuous)
                                .fill(card.key.fill)
                        )

                    Text(card.key.tag.uppercased())
                        .font(.footnote.weight(.semibold))
                        .tracking(0.3)
                        .foregroundStyle(card.key.tagColor)

                    Spacer(minLength: 4)

                    Image(systemName: "chevron.down")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .rotationEffect(.degrees(isOpen ? 180 : 0))
                }

                Text(card.headline)
                    .font(.headline)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)

                Text(card.detail)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)

                if isOpen {
                    details
                        .transition(.opacity)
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
        .accessibilityHint(isOpen ? "Chiude il dettaglio" : "Apre il dettaglio")
    }

    @ViewBuilder
    private var details: some View {
        if !card.rows.isEmpty {
            Divider().padding(.vertical, 2)

            VStack(spacing: 8) {
                ForEach(card.rows) { row in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(row.label)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        if let hint = row.hint {
                            Text(hint)
                                .font(.caption)
                                .foregroundStyle(.tertiary)
                        }
                        Spacer(minLength: 8)
                        Text(row.value)
                            .font(.subheadline.weight(.semibold))
                            .monospacedDigit()
                            .multilineTextAlignment(.trailing)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }

        if let note = card.note {
            Text(note)
                .font(.caption)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 2)
        }
    }
}

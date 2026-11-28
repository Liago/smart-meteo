import SwiftUI

/// Le impostazioni, in un solo elenco raggruppato di sistema.
///
/// Prima erano una barra laterale con quattro destinazioni, una delle quali
/// («Impostazioni») apriva un'altra pagina con le unità: due livelli per
/// arrivare a °C/°F. Ora si arriva dall'ingranaggio di «Oggi» e tutto ciò che
/// si sceglie con un tocco sta qui, in vista; solo le schermate con un elenco
/// proprio (fonti, avvisi personali, schede) si aprono a parte.
///
/// I preferiti non stanno più qui: hanno la loro tab, «Località».
struct SettingsView: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject private var units = UnitPrefs.shared
    @StateObject private var pushService = PushNotificationService.shared

    @AppStorage(AppAppearance.key) private var appearanceRaw: String = AppAppearance.system.rawValue
    @AppStorage(ForYouPrefs.enabledKey) private var enabledRaw: String = ForYouPrefs.defaultEnabledRaw

    @State private var isLoginPresented = false
    @State private var isForYouPresented = false

    var body: some View {
        List {
            account

            Section {
                Picker(selection: $units.temperature) {
                    ForEach(TemperatureUnit.allCases) { unit in
                        Text("\(unit.label) (\(unit.short))").tag(unit)
                    }
                } label: {
                    SettingsIcon(title: "Temperatura", symbol: "thermometer.medium", color: .red)
                }

                Picker(selection: $units.wind) {
                    ForEach(WindUnit.allCases) { unit in
                        Text("\(unit.label) (\(unit.short))").tag(unit)
                    }
                } label: {
                    SettingsIcon(title: "Vento", symbol: "wind", color: .teal)
                }

                Picker(selection: $units.precipitation) {
                    ForEach(PrecipitationUnit.allCases) { unit in
                        Text("\(unit.label) (\(unit.short))").tag(unit)
                    }
                } label: {
                    SettingsIcon(title: "Precipitazioni", symbol: "drop.fill", color: .blue)
                }
            } header: {
                Text("Unità di misura")
            } footer: {
                Text("Gli avvisi personali restano nell'unità in cui li hai scritti: la soglia vive sul server.")
            }

            Section("App") {
                Button {
                    isForYouPresented = true
                } label: {
                    HStack {
                        SettingsIcon(title: "Schede «Per te»", symbol: "sparkles", color: .orange)
                        Spacer()
                        Text("\(ForYouPrefs.keys(enabledRaw).count) accese")
                            .foregroundStyle(.secondary)
                    }
                }
                .foregroundStyle(.primary)

                NavigationLink {
                    AlertRulesView()
                } label: {
                    SettingsIcon(title: "Avvisi personali", symbol: "bell.badge.fill", color: .pink)
                }

                NavigationLink {
                    SourcesView()
                } label: {
                    HStack {
                        SettingsIcon(title: "Fonti dati", symbol: "square.stack.3d.up.fill", color: .green)
                        Spacer()
                        Text("\(appState.weatherSources.filter(\.active).count) attive")
                            .foregroundStyle(.secondary)
                    }
                }

                Picker(selection: $appearanceRaw) {
                    ForEach(AppAppearance.allCases) { option in
                        Text(option.label).tag(option.rawValue)
                    }
                } label: {
                    SettingsIcon(title: "Aspetto", symbol: "circle.lefthalf.filled", color: .indigo)
                }
            }

            Section {
                Toggle(isOn: Binding(
                    get: { pushService.isAuthorized },
                    set: { nuovo in
                        // Il consenso si revoca solo da iOS: un interruttore
                        // che finge di spegnerle lascerebbe l'utente convinto
                        // di averle tolte mentre continuano ad arrivare.
                        if nuovo { pushService.requestAuthorization() }
                    }
                )) {
                    SettingsIcon(title: "Allerte push", symbol: "exclamationmark.triangle.fill", color: .yellow)
                }
                .disabled(pushService.isAuthorized)
            } header: {
                Text("Notifiche")
            } footer: {
                Text(pushService.isAuthorized
                     ? "Attive. Per disattivarle, Impostazioni di iOS › Smart Meteo."
                     : "Allerte della protezione civile e dei provider meteo per la tua zona.")
            }

            Section {
                LabeledContent("Versione", value: AppInfo.full)
            } footer: {
                Text("Smart Meteo aggrega più fonti meteo in una previsione sola.")
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Impostazioni")
        .sheet(isPresented: $isLoginPresented) {
            LoginView()
        }
        .sheet(isPresented: $isForYouPresented) {
            ForYouSettingsView()
        }
    }

    // MARK: - Account

    @ViewBuilder
    private var account: some View {
        Section {
            if appState.isAuthenticated {
                HStack(spacing: 14) {
                    avatar
                    VStack(alignment: .leading, spacing: 2) {
                        Text(appState.currentUser?.email ?? "Account")
                            .font(.headline)
                            .lineLimit(1)
                            .truncationMode(.middle)
                        Text("Preferiti sincronizzati")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 4)

                Button("Esci", role: .destructive) {
                    Task { try? await AuthService.shared.signOut() }
                }
            } else {
                Button {
                    isLoginPresented = true
                } label: {
                    HStack(spacing: 14) {
                        avatar
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Accedi")
                                .font(.title3.weight(.semibold))
                                .foregroundStyle(.primary)
                            Text("Ritrova i preferiti su ogni dispositivo")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.tertiary)
                    }
                    .padding(.vertical, 4)
                }
            }
        }
    }

    private var avatar: some View {
        Image(systemName: "person.crop.circle.fill")
            .font(.system(size: 46))
            .symbolRenderingMode(.hierarchical)
            .foregroundStyle(.secondary)
    }
}

/// L'etichetta di una riga di impostazioni: icona bianca su quadrato colorato,
/// come in Impostazioni di iOS.
struct SettingsIcon: View {
    let title: String
    let symbol: String
    let color: Color

    var body: some View {
        Label {
            Text(title)
        } icon: {
            Image(systemName: symbol)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.white)
                .frame(width: 29, height: 29)
                .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(color))
        }
    }
}

// MARK: - Aspetto

/// Chiaro, scuro o come il sistema.
///
/// Il ridisegno di settembre forzava la modalità chiara, perché i fondi
/// pastello per condizione non avevano un equivalente scuro leggibile. Con i
/// colori semantici il problema non esiste più e il default torna quello di
/// ogni app di sistema: seguire iOS.
enum AppAppearance: String, CaseIterable, Identifiable {
    case system
    case light
    case dark

    static let key = "smart-meteo-appearance"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .system: return "Automatico"
        case .light: return "Chiaro"
        case .dark: return "Scuro"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }
}

#Preview {
    NavigationStack {
        SettingsView()
            .environmentObject(AppState.shared)
    }
}

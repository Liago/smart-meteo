import SwiftUI

/// Le quattro tab dell'app. Il valore grezzo è quello di
/// `AppState.selectedTab`, così una schermata può cambiare tab da sola (scelta
/// una località, si torna su «Oggi»).
enum RootTab: Int {
    case today = 0
    case week = 1
    case forYou = 2
    case locations = 3
}

/// La radice: una `TabView` di sistema al posto della dashboard unica con
/// sezioni collassabili e barra laterale.
///
/// Su iOS 26 la barra è il vetro di sistema che galleggia sul contenuto e si
/// rimpicciolisce scorrendo: niente da disegnare a mano, e si comporta come in
/// ogni altra app dell'iPhone. Il colore della selezione è l'accento della
/// condizione in corso — l'unico posto, oltre ai glifi, in cui il meteo tinge
/// l'interfaccia.
struct ContentView: View {
    @EnvironmentObject var appState: AppState
    @AppStorage(AppAppearance.key) private var appearanceRaw: String = AppAppearance.system.rawValue

    @State private var isPushAlertsPresented = false

    private var appearance: AppAppearance {
        AppAppearance(rawValue: appearanceRaw) ?? .system
    }

    private var accent: Color {
        guard case .success(let forecast) = appState.weatherState else { return SkyCondition.rain.accent }
        return SkyCondition.from(forecast.current).accent
    }

    var body: some View {
        TabView(selection: $appState.selectedTab) {
            Tab("Oggi", systemImage: "sun.max", value: RootTab.today.rawValue) {
                TodayView()
            }

            Tab("Settimana", systemImage: "calendar", value: RootTab.week.rawValue) {
                WeekView()
            }

            Tab("Per te", systemImage: "sparkles", value: RootTab.forYou.rawValue) {
                ForYouView()
            }

            Tab("Località", systemImage: "mappin.and.ellipse", value: RootTab.locations.rawValue) {
                LocationsView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .tint(accent)
        .preferredColorScheme(appearance.colorScheme)
        // Un'allerta aperta da una notifica push arriva da qualunque tab.
        .sheet(isPresented: $isPushAlertsPresented) {
            WeatherAlertsView(alerts: appState.activeAlerts)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .onReceive(appState.$showAlertsModal) { show in
            if show {
                isPushAlertsPresented = true
                appState.showAlertsModal = false
            }
        }
    }
}

#Preview {
    ContentView()
        .environmentObject(AppState.shared)
}

import SwiftUI
import MapKit

/// La tab «Località».
///
/// Riunisce quello che prima stava in tre posti — il foglio di ricerca, la
/// schermata dei preferiti nella barra laterale e il menu contestuale sul nome
/// in dashboard. Un elenco raggruppato di sistema: la posizione attuale, poi i
/// preferiti con casa in cima, e la ricerca nel campo nativo della barra.
///
/// Scelto un luogo, l'app torna su «Oggi»: si cerca una città per vederne il
/// meteo, non per restare sull'elenco.
///
/// Le righe dei preferiti **non mostrano la temperatura**: servirebbe una
/// richiesta per ogni preferito, e inventarla sarebbe peggio che ometterla.
struct LocationsView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var search = SearchViewModel()

    private var isSearching: Bool { !search.searchQuery.isEmpty }

    /// Casa in cima, poi gli altri nell'ordine in cui sono stati salvati.
    private var favourites: [SavedLocation] {
        let casa = appState.favoriteLocations.first { appState.isHome(location: $0) }
        let altre = appState.favoriteLocations.filter { !appState.isHome(location: $0) }
        return (casa.map { [$0] } ?? []) + altre
    }

    var body: some View {
        NavigationStack {
            List {
                if isSearching {
                    results
                } else {
                    currentSection
                    favouritesSection
                }
            }
            .listStyle(.insetGrouped)
            .navigationTitle("Località")
            .searchable(text: $search.searchQuery, prompt: "Cerca città o indirizzo")
            .autocorrectionDisabled()
            .overlay {
                if search.isSelecting {
                    selectionOverlay
                }
            }
            .animation(.easeInOut(duration: 0.2), value: search.isSelecting)
        }
    }

    // MARK: - Sezioni

    private var currentSection: some View {
        Section("Dove sei") {
            Button {
                HapticManager.selection()
                appState.useDeviceLocation()
                appState.selectedTab = RootTab.today.rawValue
            } label: {
                row(
                    title: "Posizione attuale",
                    subtitle: "Usa il GPS dell'iPhone",
                    symbol: "location.fill",
                    color: .blue
                )
            }
            .buttonStyle(.plain)
        }
    }

    @ViewBuilder
    private var favouritesSection: some View {
        Section {
            if favourites.isEmpty {
                Text("Cerca una città qui sopra, poi da «Oggi» tocca il nome della località per salvarla.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            } else {
                ForEach(favourites) { location in
                    favouriteRow(location)
                }
            }
        } header: {
            Text("Preferiti")
        } footer: {
            if !favourites.isEmpty {
                Text(appState.isAuthenticated
                     ? "Scorri un luogo per toglierlo o impostarlo come casa. I preferiti sono sincronizzati con il tuo account."
                     : "Scorri un luogo per toglierlo o impostarlo come casa. Con l'accesso i preferiti ti seguono su ogni dispositivo.")
            }
        }
    }

    private func favouriteRow(_ location: SavedLocation) -> some View {
        let casa = appState.isHome(location: location)
        let attuale = location.name == appState.currentLocationName

        return Button {
            HapticManager.selection()
            appState.selectLocation(coordinate: location.coordinate, name: location.name)
            appState.selectedTab = RootTab.today.rawValue
        } label: {
            row(
                title: location.name,
                subtitle: casa ? "Casa" : (attuale ? "In visualizzazione" : nil),
                symbol: casa ? "house.fill" : "star.fill",
                color: casa ? .green : .orange,
                trailingCheck: attuale
            )
        }
        .buttonStyle(.plain)
        .swipeActions(edge: .trailing) {
            Button(role: .destructive) {
                remove(location)
            } label: {
                Label("Rimuovi", systemImage: "trash")
            }
        }
        .swipeActions(edge: .leading) {
            Button {
                HapticManager.selection()
                appState.setAsHome(location: location)
            } label: {
                Label(casa ? "Non è più casa" : "Casa", systemImage: casa ? "house.slash" : "house")
            }
            .tint(.green)
        }
        .contextMenu {
            Button {
                appState.setAsHome(location: location)
            } label: {
                Label(casa ? "Non è più casa" : "Imposta come casa", systemImage: casa ? "house.slash" : "house")
            }
            Button(role: .destructive) {
                remove(location)
            } label: {
                Label("Rimuovi dai preferiti", systemImage: "trash")
            }
        }
    }

    /// Passa da `AppState.removeFavorite`, che avvisa anche il backend: un
    /// preferito tolto solo dall'elenco locale tornerebbe al login successivo.
    private func remove(_ location: SavedLocation) {
        guard let index = appState.favoriteLocations.firstIndex(of: location) else { return }
        HapticManager.light()
        if appState.isHome(location: location) {
            appState.setAsHome(location: location)
        }
        appState.removeFavorite(at: IndexSet(integer: index))
    }

    // MARK: - Ricerca

    @ViewBuilder
    private var results: some View {
        if search.isSearching {
            HStack(spacing: 10) {
                ProgressView()
                Text("Ricerca in corso…").foregroundStyle(.secondary)
            }
        } else if search.results.isEmpty {
            ContentUnavailableView.search(text: search.searchQuery)
                .listRowBackground(Color.clear)
        } else {
            Section("Risultati") {
                ForEach(search.results, id: \.self) { result in
                    Button {
                        HapticManager.selection()
                        search.selectLocation(result) {
                            search.searchQuery = ""
                            appState.selectedTab = RootTab.today.rawValue
                        }
                    } label: {
                        row(
                            title: result.title,
                            subtitle: result.subtitle.isEmpty ? nil : result.subtitle,
                            symbol: "mappin",
                            color: .red
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    // MARK: - Riga

    private func row(
        title: String,
        subtitle: String?,
        symbol: String,
        color: Color,
        trailingCheck: Bool = false
    ) -> some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.white)
                .frame(width: 32, height: 32)
                .background(Circle().fill(color))

            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .font(.body)
                    .lineLimit(1)
                if let subtitle {
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

            Spacer(minLength: 4)

            if trailingCheck {
                Image(systemName: "checkmark")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.tint)
            }
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var selectionOverlay: some View {
        VStack(spacing: 12) {
            ProgressView().controlSize(.large)
            if let city = search.selectedCityName {
                Text(city).font(.headline)
            }
            Text("Caricamento previsioni…")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .padding(28)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .transition(.opacity)
    }
}

#Preview {
    LocationsView()
        .environmentObject(AppState.shared)
}

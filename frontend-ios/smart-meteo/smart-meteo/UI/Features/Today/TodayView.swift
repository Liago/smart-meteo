import SwiftUI

/// La tab «Oggi».
///
/// Prende il posto della dashboard a sezioni collassabili. L'ordine segue
/// l'urgenza, non la tipologia del dato:
///
/// 1. la condizione in corso, senza card — si capisce che tempo fa prima di
///    leggere qualunque altra cosa;
/// 2. le allerte, poi il nowcast «Pioggia fra 25 minuti»: le due cose che
///    possono far cambiare programma nei prossimi minuti;
/// 3. le prossime ore e sei tessere (vento, umidità, UV, aria, pressione,
///    sole) che rispondono a «e il resto?» senza aprire nulla;
/// 4. in fondo, quanto le fonti sono d'accordo.
///
/// La settimana, le schede «Per te» e le località hanno ciascuna la propria
/// tab: niente si apre e si chiude più, ogni cosa ha un posto fisso.
struct TodayView: View {
    /// Ridisegna quando cambiano le unità: le funzioni di formattazione
    /// leggono `UnitPrefs.shared` ma non possono osservarlo.
    @ObservedObject private var units = UnitPrefs.shared
    @EnvironmentObject var appState: AppState
    /// I testi di Claude: arrivano dopo la previsione, che non li aspetta.
    @ObservedObject private var briefingStore = BriefingStore.shared
    /// Qui e non nel foglio, così chiudendolo la conversazione non si perde.
    @StateObject private var chat = WeatherChatViewModel()

    @State private var isAlertsPresented = false
    @State private var isAirPresented = false
    @State private var isChatPresented = false
    @State private var detail: HourlyDetailTarget?
    /// L'ora toccata sulla curva delle prossime ore.
    @State private var scrubIndex = 0

    private var forecast: ForecastResponse? {
        if case .success(let forecast) = appState.weatherState { return forecast }
        return nil
    }

    private var condition: SkyCondition { SkyCondition.from(forecast?.current) }
    private var theme: WeatherTheme { WeatherTheme.of(condition) }

    /// nil finché la previsione non c'è: prima non c'è niente da raccontare.
    private var briefingKey: String? {
        guard let forecast, let coordinate = appState.currentLocation?.coordinate else { return nil }
        return "\(coordinate.latitude),\(coordinate.longitude),\(forecast.generatedAt)"
    }

    private var placeName: String? {
        let name = appState.currentLocationName
        return AppState.invalidLocationNames.contains(name) ? nil : name
    }

    private var isFavorite: Bool { appState.isFavorite(name: appState.currentLocationName) }
    private var isHome: Bool { appState.homeLocation?.name == appState.currentLocationName }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    switch appState.weatherState {
                    case .idle:
                        ContentUnavailableView(
                            "In attesa della posizione",
                            systemImage: "location",
                            description: Text("Consenti l'accesso alla posizione o scegli una località dalla tab Località.")
                        )
                        .padding(.top, 60)
                    case .loading:
                        loading
                    case .success(let forecast):
                        content(forecast)
                    case .error(let error):
                        errorView(error)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
            }
            .background(Duet.page)
            .refreshable {
                HapticManager.medium()
                if let location = appState.currentLocation {
                    appState.fetchWeather(for: location)
                }
            }
            .navigationTitle(appState.currentLocationName)
            .navigationSubtitle(HeroText.subtitle(forecast))
            .toolbarTitleMenu { titleMenu }
            .toolbar {
                if briefingStore.isEnabled, appState.currentLocation != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            HapticManager.light()
                            isChatPresented = true
                        } label: {
                            Image(systemName: "text.bubble")
                        }
                        .accessibilityLabel("Chiedi a Claude")
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    NavigationLink {
                        SettingsView()
                    } label: {
                        Image(systemName: "gearshape")
                    }
                    .accessibilityLabel("Impostazioni")
                }
            }
        }
        .sheet(isPresented: $isAlertsPresented) {
            WeatherAlertsView(alerts: appState.activeAlerts)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $isAirPresented) {
            if let current = forecast?.current {
                AirQualityDetailView(current: current, explanation: briefingStore.briefing?.air)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
        .sheet(isPresented: $isChatPresented) {
            if let coordinate = appState.currentLocation?.coordinate {
                WeatherChatView(
                    viewModel: chat,
                    lat: coordinate.latitude,
                    lon: coordinate.longitude,
                    place: placeName
                )
                .environmentObject(appState)
            }
        }
        // Una volta per previsione: cambia con la località e a ogni
        // aggiornamento, e annulla da sola la richiesta precedente.
        .task(id: briefingKey) {
            guard briefingKey != nil, let coordinate = appState.currentLocation?.coordinate else { return }
            await briefingStore.load(lat: coordinate.latitude, lon: coordinate.longitude)
        }
        .hourlyDetailSheet($detail, forecast: forecast, theme: theme)
        // Cambiando località il dito resta dov'era ma le ore no: senza questo
        // la curva si aprirebbe su un'ora della località precedente.
        .onChange(of: appState.currentLocationName) { _, _ in
            detail = nil
            scrubIndex = 0
        }
    }

    // MARK: - Menu del titolo

    /// Il nome della località è anche un menu, come i titoli delle app di
    /// sistema: lì si salva il luogo o lo si imposta come casa, e da lì si va a
    /// cambiarlo. Prima queste azioni stavano in un menu contestuale a
    /// pressione lunga, che nessuno scopre da solo.
    @ViewBuilder
    private var titleMenu: some View {
        Button {
            appState.selectedTab = RootTab.locations.rawValue
        } label: {
            Label("Cambia località", systemImage: "mappin.and.ellipse")
        }

        Button {
            HapticManager.selection()
            appState.toggleFavorite()
        } label: {
            Label(
                isFavorite ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti",
                systemImage: isFavorite ? "star.slash" : "star"
            )
        }

        if isFavorite,
           let fav = appState.favoriteLocations.first(where: { $0.name == appState.currentLocationName }) {
            Button {
                HapticManager.selection()
                appState.setAsHome(location: fav)
            } label: {
                Label(
                    isHome ? "Non è più casa" : "Imposta come casa",
                    systemImage: isHome ? "house.slash" : "house"
                )
            }
        }
    }

    // MARK: - Contenuto

    @ViewBuilder
    private func content(_ forecast: ForecastResponse) -> some View {
        let today = DailyRowsView.today(forecast.daily)

        TodayHero(
            current: forecast.current,
            today: today,
            condition: condition,
            isNight: HeroText.isNightNow(forecast)
        )
            .padding(.top, 4)
            .padding(.bottom, 4)

        if !appState.activeAlerts.isEmpty {
            AlertSummaryRow(alerts: appState.activeAlerts) {
                isAlertsPresented = true
            }
        }

        if let nextHour = forecast.forecastNextHour,
           let headline = HeroText.nowcastLine(nextHour) {
            NowcastCard(nextHour: nextHour, headline: headline)
        }

        if let briefing = briefingStore.briefing {
            BriefingCard(briefing: briefing)
        } else if briefingStore.isLoading {
            BriefingPlaceholder()
        }

        let hours = HeroText.upcomingHours(forecast)
        if hours.count > 1 {
            HourlyCurveCard(
                hours: hours,
                accent: theme.accent,
                sunrise: HeroText.hour(forecast.astronomy?.sunrise),
                sunset: HeroText.hour(forecast.astronomy?.sunset),
                scrubIndex: $scrubIndex
            ) {
                HapticManager.light()
                open(.temperature, forecast)
            }
        }

        tiles(forecast, today: today)

        if let astronomy = forecast.astronomy {
            SunMoonCard(astronomy: astronomy)
        }

        NavigationLink {
            SourcesDetailView(
                sources: forecast.sourcesUsed,
                confidence: forecast.confidence,
                explanation: briefingStore.briefing?.sources
            )
        } label: {
            SourcesSummaryRow(sources: forecast.sourcesUsed, confidence: forecast.confidence)
        }
        .buttonStyle(.plain)

        Text("Smart Meteo \(AppInfo.version)")
            .font(.caption)
            .foregroundStyle(.secondary)
            .padding(.top, 4)
    }

    private func open(_ metric: HourlyMetric, _ forecast: ForecastResponse) {
        detail = HourlyDetailTarget(
            id: HourlyForecastView.openingDate(for: forecast.hourly ?? []),
            metric: metric
        )
    }

    // MARK: - Tessere

    private func tiles(_ forecast: ForecastResponse, today: DailyForecast?) -> some View {
        let current = forecast.current
        let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

        return LazyVGrid(columns: columns, spacing: 12) {
            if let wind = current.windSpeed {
                MetricTile(
                    title: "Vento",
                    symbol: "wind",
                    value: Units.windValue(fromMs: wind),
                    unit: Units.windSymbol,
                    note: HeroText.windNote(current),
                    action: { open(.wind, forecast) }
                )
            }

            if let humidity = current.humidity {
                MetricTile(
                    title: "Umidità",
                    symbol: "humidity",
                    value: "\(Int(humidity.rounded()))%",
                    note: current.dewPoint.map { "Punto di rugiada \(Units.temp($0))" } ?? "Umidità relativa",
                    action: { open(.humidity, forecast) }
                )
            }

            if let uv = current.uvIndex ?? today?.uvIndexMax {
                MetricTile(
                    title: "Indice UV",
                    symbol: "sun.max",
                    value: HeroText.uv(uv),
                    unit: HeroText.uvLevel(uv),
                    note: HeroText.uvNote(uv),
                    action: { open(.uv, forecast) }
                ) {
                    ScaleBar(ratio: uv / 11)
                }
            }

            if let air = HeroText.air(current) {
                MetricTile(
                    title: "Qualità aria",
                    symbol: "aqi.medium",
                    value: air.value,
                    unit: air.label,
                    note: current.airQuality != nil ? "\(air.note) · tocca per gli inquinanti" : air.note,
                    action: current.airQuality != nil ? { isAirPresented = true } : nil
                ) {
                    ScaleBar(ratio: air.ratio)
                }
            }

            if let pressure = current.pressure {
                MetricTile(
                    title: "Pressione",
                    symbol: "gauge.with.dots.needle.33percent",
                    value: "\(Int(pressure.rounded()))",
                    unit: "hPa",
                    note: HeroText.pressureNote(pressure)
                )
            }

            if let visibility = current.visibility {
                MetricTile(
                    title: "Visibilità",
                    symbol: "eye",
                    value: Units.number(visibility, decimals: visibility < 10 ? 1 : 0),
                    unit: "km",
                    note: HeroText.visibilityNote(visibility)
                )
            }
        }
    }

    // MARK: - Stati

    private var loading: some View {
        VStack(spacing: 14) {
            ProgressView()
                .controlSize(.large)
            Text("Caricamento previsioni…")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 140)
    }

    private func errorView(_ error: Error) -> some View {
        ContentUnavailableView {
            Label("Previsione non disponibile", systemImage: "exclamationmark.icloud")
        } description: {
            Text(error.localizedDescription)
        } actions: {
            Button("Riprova") {
                if let location = appState.currentLocation {
                    appState.fetchWeather(for: location)
                }
            }
            .buttonStyle(.borderedProminent)
        }
        .padding(.top, 60)
    }
}

#Preview {
    TodayView()
        .environmentObject(AppState.shared)
}

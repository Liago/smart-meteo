import SwiftUI
import UIKit

/// Il linguaggio visivo dell'app, dal revamp nativo (2026-11).
///
/// Il ridisegno di settembre tingeva **tutta la pagina** del colore della
/// condizione — crema col sole, azzurro con la pioggia — e per farlo forzava la
/// modalità chiara: i pastelli non hanno una versione scura leggibile. Il revamp
/// sceglie l'opposto, seguendo le Human Interface Guidelines: fondo e superfici
/// sono i **colori semantici di sistema**, quindi chiaro e scuro arrivano gratis
/// e restano coerenti con il resto di iOS, e la condizione meteo vive in due
/// posti soli — il glifo multicolore e l'**accento** (tab bar, link, grafici).
///
/// I nomi dei token (`Duet`, `WeatherTheme`) restano quelli di prima di
/// proposito: le schermate secondarie (dettaglio orario, fonti, avvisi
/// personali, schede) li leggono già, e ridefinirne i valori le porta sul nuovo
/// linguaggio — scuro compreso — senza riscriverle una per una.
///
/// Riferimento: il canvas di design «Smart Meteo iOS — Revamp».

// MARK: - Colori adattivi

extension Color {
    /// Un colore con due valori, chiaro e scuro, risolto da iOS al momento del
    /// disegno: cambia da solo quando l'utente cambia aspetto.
    ///
    /// I due `UIColor` si costruiscono **prima** della closure: iOS la chiama
    /// a ogni cambio di aspetto, e lì dentro non si deve dipendere da nulla che
    /// stia sul main actor.
    static func adaptive(light: String, dark: String) -> Color {
        let chiaro = UIColor(Color(hex: light))
        let scuro = UIColor(Color(hex: dark))
        return Color(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? scuro : chiaro
        })
    }
}

// MARK: - Condizione

/// Le famiglie di condizione che cambiano l'accento.
///
/// Sono cinque, non le sette di `WeatherCondition` del backend: nebbia e
/// nuvoloso condividono lo stesso accento perché nessuno dei due ha un colore
/// proprio, e distinguerli darebbe due grigi che nessuno saprebbe leggere.
enum SkyCondition: String, CaseIterable {
    case clear
    case cloudy
    case rain
    case snow
    case storm

    /// Ricava la condizione dal blocco `current` della risposta.
    ///
    /// Si legge prima `condition` (già normalizzata dal backend) e solo in
    /// mancanza di quella il codice WMO: il backend ha più fonti per decidere
    /// di quante ne abbia il client.
    static func from(_ current: ForecastCurrent?) -> SkyCondition {
        guard let current else { return .clear }

        switch current.condition.lowercased() {
        case "clear": return .clear
        case "cloudy", "fog": return .cloudy
        case "rain": return .rain
        case "snow": return .snow
        case "storm": return .storm
        default: break
        }

        return from(code: current.conditionCode)
    }

    /// Ripiego sul codice WMO, quando `condition` non dice niente di utile.
    static func from(code: String?) -> SkyCondition {
        guard let code, let wmo = Int(code) else { return .clear }
        switch wmo {
        case 0, 1: return .clear
        case 2, 3, 45, 48: return .cloudy
        case 71, 73, 75, 77, 85, 86: return .snow
        case 95, 96, 99: return .storm
        default: return .rain
        }
    }

    var label: String {
        switch self {
        case .clear: return "Sereno"
        case .cloudy: return "Nuvoloso"
        case .rain: return "Pioggia"
        case .snow: return "Neve"
        case .storm: return "Temporale"
        }
    }

    /// Il glifo della condizione, quando manca un codice più preciso.
    var heroSymbol: String {
        switch self {
        case .clear: return "sun.max.fill"
        case .cloudy: return "cloud.fill"
        case .rain: return "cloud.rain.fill"
        case .snow: return "snowflake"
        case .storm: return "cloud.bolt.rain.fill"
        }
    }

    /// L'accento della condizione, in due valori.
    ///
    /// Quelli chiari sono scuriti rispetto ai colori di sistema perché fanno
    /// anche da **testo** (i link, «Dettaglio»): `systemBlue` su bianco sta a
    /// 4,0:1, sotto la soglia di 4,5 per il testo piccolo. Gli scuri sono
    /// schiariti per la ragione speculare.
    var accent: Color {
        switch self {
        case .clear: return .adaptive(light: "B85400", dark: "FFB340")
        case .cloudy: return .adaptive(light: "4F5B6E", dark: "AEB8C8")
        case .rain: return .adaptive(light: "0A6CDF", dark: "4DA3FF")
        case .snow: return .adaptive(light: "1F6F92", dark: "7CC4E4")
        case .storm: return .adaptive(light: "6544B8", dark: "B9A3FF")
        }
    }
}

// MARK: - Tema

/// Il tema di una schermata. Prima ogni campo era una tinta della condizione;
/// ora solo `accent` lo è, gli altri sono semantici.
struct WeatherTheme {
    /// Sfondo della pagina: il grigio raggruppato di sistema.
    let page: Color
    /// Riempimento di un elemento selezionato (giorno nel dettaglio orario).
    let hero: Color
    /// Inchiostro sopra `hero`.
    let ink: Color
    /// Accento: grafici, selezioni, link.
    let accent: Color
    /// Colore di un glifo decorativo.
    let glyph: Color

    static func of(_ condition: SkyCondition) -> WeatherTheme {
        let accent = condition.accent
        return WeatherTheme(
            page: Duet.page,
            hero: accent.opacity(0.18),
            ink: Duet.ink,
            accent: accent,
            glyph: accent.opacity(0.5)
        )
    }
}

// MARK: - Neutri, semantici, misure

/// I token che non dipendono dalla condizione.
enum Duet {

    // Fondo e superfici: la scala raggruppata di sistema.
    static let page = Color(uiColor: .systemGroupedBackground)
    static let surface = Color(uiColor: .secondarySystemGroupedBackground)
    /// Superficie *dentro* una card: le metriche del dettaglio orario, le
    /// fasce orarie di un giorno aperto.
    static let surfaceInset = Color(uiColor: .tertiarySystemGroupedBackground)
    /// Bottoni rotondi sopra la pagina (chiudi, indietro).
    static let control = Color(uiColor: .tertiarySystemFill)
    static let chip = Color(uiColor: .tertiarySystemFill)

    // Inchiostro
    static let ink = Color.primary
    static let inkSecondary = Color.secondary
    static let inkTertiary = Color(uiColor: .tertiaryLabel)
    static let hairline = Color(uiColor: .separator)

    // Semantici: valori chiari scuriti per reggere come testo su bianco.
    static let green = Color(uiColor: .systemGreen)
    static let greenInk = Color.adaptive(light: "248A3D", dark: "30D158")
    static let yellow = Color.adaptive(light: "9A6400", dark: "FFCC00")
    static let orangeRed = Color.adaptive(light: "C2410C", dark: "FF7A59")
    /// Blu del dato: probabilità di pioggia nelle righe dei giorni e delle ore.
    static let dataBlue = Color.adaptive(light: "1F6FD1", dark: "64B0FF")
    /// Le barre della pioggia, che non sono testo e possono essere più vive.
    static let rainBar = Color(uiColor: .systemBlue)

    // Tinte delle allerte
    static let tintYellow = Color.adaptive(light: "FFF2CC", dark: "3A2E0A")
    static let tintOrange = Color.adaptive(light: "FDE2D8", dark: "40201A")
    static let tintTeal = Color.adaptive(light: "DFF1F1", dark: "12302F")

    // Raggi: continui, come le card di sistema.
    static let rSmall: CGFloat = 14
    static let rCard: CGFloat = 22
    static let rPanel: CGFloat = 24
    static let rSheet: CGFloat = 28
    static let rHero: CGFloat = 30

    // Ombre. Su fondo grigio la gerarchia la fa il bianco della card, non
    // l'ombra, e al buio un'ombra non si vede: restano appena accennate.
    static let shadowControl = Color.black.opacity(0.04)
    static let shadowCard = Color.black.opacity(0.03)
    static let shadowOpenCard = Color.black.opacity(0.08)

    // Animazioni
    static let toggle = Animation.easeInOut(duration: 0.18)
    static let section = Animation.spring(response: 0.35, dampingFraction: 0.85)
    static let cardExpand = Animation.spring(response: 0.38, dampingFraction: 0.82)
    static let themeChange = Animation.easeInOut(duration: 0.4)
}

// MARK: - Card

/// Il contenitore di tutte le schede: superficie raggruppata, raggio continuo.
struct MeteoCard<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: () -> Content

    var body: some View {
        content()
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: Duet.rPanel, style: .continuous)
                    .fill(Duet.surface)
            )
    }
}

/// L'intestazione piccola in maiuscolo di una card («PROSSIME ORE»).
struct CardCaption: View {
    let text: String
    var symbol: String? = nil

    var body: some View {
        HStack(spacing: 6) {
            if let symbol {
                Image(systemName: symbol)
                    .imageScale(.small)
            }
            Text(text.uppercased())
                .tracking(0.3)
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(.secondary)
        .accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Tipografia

extension Font {
    /// Il titolo delle schermate secondarie. Era il serif New York del
    /// ridisegno; il revamp torna a SF Pro, come il resto del sistema.
    static func duetDisplay(_ size: CGFloat) -> Font {
        .system(size: size, weight: .bold)
    }

    /// La UI: SF Pro, con i pesi dell'handoff.
    static func duetUI(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight)
    }
}

// MARK: - Simboli meteo

/// Da codice WMO (o condizione testuale) al nome SF Symbol.
///
/// Viveva identica in quattro viste — `CurrentWeatherView`,
/// `HourlyForecastView`, `DailyForecastView`, `WeatherChartView` — che è il
/// modo in cui due schermate cominciano a mostrare icone diverse per la stessa
/// ora. Il ridisegno le fa convergere qui.
enum WeatherSymbol {
    static func name(for code: String?) -> String {
        guard let code else { return "cloud.sun.fill" }

        if let wmo = Int(code) {
            switch wmo {
            case 0: return "sun.max.fill"
            case 1, 2: return "cloud.sun.fill"
            case 3: return "cloud.fill"
            case 45, 48: return "cloud.fog.fill"
            case 51, 53, 55, 56, 57: return "cloud.drizzle.fill"
            case 61, 63, 65, 66, 67, 80, 81: return "cloud.rain.fill"
            case 71, 73, 75, 77, 85, 86: return "snowflake"
            case 82, 95, 96, 99: return "cloud.bolt.rain.fill"
            default: return "cloud.sun.fill"
            }
        }

        switch code.lowercased() {
        case "clear", "sunny": return "sun.max.fill"
        case "cloudy": return "cloud.fill"
        case "rain": return "cloud.rain.fill"
        case "snow": return "cloud.snow.fill"
        case "storm": return "cloud.bolt.rain.fill"
        case "fog": return "cloud.fog.fill"
        case "partly-cloudy", "partly cloudy": return "cloud.sun.fill"
        default: return "cloud.sun.fill"
        }
    }

    /// La variante notturna, per le ore fra il tramonto e l'alba: un sole
    /// alle 23 è il dettaglio che fa sembrare sbagliata un'intera striscia.
    static func name(for code: String?, isNight: Bool) -> String {
        let base = name(for: code)
        guard isNight else { return base }
        switch base {
        case "sun.max.fill": return "moon.stars.fill"
        case "cloud.sun.fill": return "cloud.moon.fill"
        default: return base
        }
    }
}

/// Un glifo meteo a colori: sole giallo, gocce azzurre, fulmine giallo, e la
/// nuvola **grigia nel chiaro e bianca nello scuro**.
///
/// Non è `.multicolor`: quella modalità disegna la nuvola sempre bianca, perché
/// Meteo di Apple la usa solo su cieli scuri. Sul grigio raggruppato del chiaro
/// la nuvola della hero si confondeva con lo sfondo, e nella striscia oraria,
/// che sta su una card bianca, spariva del tutto. Qui ogni simbolo riceve una
/// palette esplicita, nell'ordine dei suoi livelli (la nuvola è sempre il
/// primo).
struct WeatherGlyph: View {
    let symbol: String
    var size: CGFloat = 24

    static let cloud = Color.adaptive(light: "9AA3AF", dark: "E5E7EB")
    static let sun = Color(uiColor: .systemYellow)
    static let rain = Color(uiColor: .systemBlue)
    static let snow = Color.adaptive(light: "5AC8FA", dark: "8FD8FF")
    static let moon = Color.adaptive(light: "8E8EA0", dark: "E5E5EA")

    var body: some View {
        let colori = Self.palette(for: symbol)
        Image(systemName: symbol)
            .symbolRenderingMode(.palette)
            .foregroundStyle(colori.0, colori.1, colori.2)
            .font(.system(size: size))
            .frame(width: size * 1.3, height: size * 1.15)
            .accessibilityHidden(true)
    }

    /// I colori dei livelli del simbolo, dal primo al terzo.
    static func palette(for symbol: String) -> (Color, Color, Color) {
        if symbol.hasPrefix("sun.max") { return (sun, sun, sun) }
        if symbol.hasPrefix("sunrise") || symbol.hasPrefix("sunset") { return (sun, cloud, cloud) }
        if symbol == "snowflake" { return (snow, snow, snow) }
        // Le fasi prima della luna con le stelle: anche il loro nome comincia
        // per «moon», ma il secondo livello è la parte in ombra, non una stella.
        if symbol.hasPrefix("moonphase") { return (moon, moon, moon) }
        if symbol.hasPrefix("moon") { return (moon, sun, sun) }
        if symbol.hasPrefix("cloud.sun") { return (cloud, sun, sun) }
        if symbol.hasPrefix("cloud.moon") { return (cloud, moon, moon) }
        if symbol.hasPrefix("cloud.bolt") { return (cloud, sun, rain) }
        if symbol.hasPrefix("cloud.snow") || symbol.hasPrefix("cloud.sleet") { return (cloud, snow, snow) }
        if symbol.hasPrefix("cloud.rain") || symbol.hasPrefix("cloud.drizzle") || symbol.hasPrefix("cloud.heavyrain") {
            return (cloud, rain, rain)
        }
        return (cloud, cloud, cloud)
    }
}

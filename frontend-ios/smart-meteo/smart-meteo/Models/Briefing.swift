import Foundation

/// I testi scritti da Claude sulla previsione (`GET /api/ai/briefing`).
///
/// I numeri e il livello di fiducia li calcola il backend: di Claude c'è solo
/// il testo che li racconta.
struct Briefing: Decodable {
    let generatedAt: String
    let title: String
    let day: String
    /// Confronto con la media climatica; assente se l'archivio non risponde.
    let comparison: String?
    let reliability: String
    let periods: [BriefingPeriod]
    let air: String?
    let sources: String?
    let alerts: [BriefingAlert]
    let normal: ClimateNormal?

    enum CodingKeys: String, CodingKey {
        case generatedAt = "generated_at"
        case title, day, comparison, reliability, periods, air, sources, alerts, normal
    }
}

/// Una fascia delle prossime 48 ore («Domani, mattina»).
struct BriefingPeriod: Decodable, Identifiable {
    let id: String
    let label: String
    let text: String
    let tempMin: Double
    let tempMax: Double
    let precipitationProb: Double?
    let gustKmh: Double?
    /// "alta", "media" o "bassa".
    let confidence: String
    let reasons: [String]

    enum CodingKeys: String, CodingKey {
        case id, label, text, confidence, reasons
        case tempMin = "temp_min"
        case tempMax = "temp_max"
        case precipitationProb = "precipitation_prob"
        case gustKmh = "gust_kmh"
    }
}

struct BriefingAlert: Decodable, Identifiable {
    /// Lo stesso id dell'allerta nella previsione.
    let id: String
    let explanation: String
    let advice: String
}

struct ClimateNormal: Decodable {
    let period: String
    let tempMax: Double
    let tempMin: Double

    enum CodingKeys: String, CodingKey {
        case period
        case tempMax = "temp_max"
        case tempMin = "temp_min"
    }
}

/// Un messaggio della conversazione con Claude.
struct ChatTurn: Identifiable, Equatable {
    enum Role: String {
        case user, assistant
    }

    let id = UUID()
    let role: Role
    let text: String
}

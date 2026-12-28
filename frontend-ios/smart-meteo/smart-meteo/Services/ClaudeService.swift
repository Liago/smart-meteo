import Foundation
import Combine

/// Gli errori delle funzioni di Claude, già in parole per chi legge.
enum ClaudeError: LocalizedError, Equatable {
    case dailyLimit
    case notConfigured
    case sessionExpired
    case timeout
    case unavailable

    /// Il backend manda un codice stabile accanto al messaggio.
    static func from(status: Int, code: String?) -> ClaudeError {
        if status == 401 { return .sessionExpired }
        switch code {
        case "daily_limit": return .dailyLimit
        case "not_configured": return .notConfigured
        case "timeout": return .timeout
        default: return status == 504 ? .timeout : .unavailable
        }
    }

    var errorDescription: String? {
        switch self {
        case .dailyLimit:
            return "Il limite di domande per oggi è stato raggiunto. Riprova domani."
        case .notConfigured:
            return "Le domande a Claude non sono ancora attive."
        case .sessionExpired:
            return "La sessione è scaduta. Accedi di nuovo."
        case .timeout:
            return "La risposta ha richiesto troppo tempo. Riprova, magari con una domanda più semplice."
        case .unavailable:
            return "Claude non risponde in questo momento. Riprova fra poco."
        }
    }
}

/// Le chiamate a Claude, sempre attraverso il backend: la chiave dell'API non
/// sta nell'app, da dove chiunque potrebbe estrarla.
struct ClaudeService {
    static let shared = ClaudeService()

    private struct ErrorBody: Decodable {
        let code: String?
    }

    func isEnabled() async throws -> Bool {
        struct Status: Decodable { let enabled: Bool }
        let status: Status = try await send(URLRequest(url: try url("/api/ai/status")))
        return status.enabled
    }

    func briefing(lat: Double, lon: Double) async throws -> Briefing {
        try await send(URLRequest(url: try url("/api/ai/briefing?lat=\(lat)&lon=\(lon)")))
    }

    func ask(turns: [ChatTurn], lat: Double, lon: Double, place: String?, token: String) async throws -> String {
        struct Answer: Decodable { let answer: String }

        var body: [String: Any] = [
            "lat": lat,
            "lon": lon,
            "utcOffsetSeconds": TimeZone.current.secondsFromGMT(),
            "messages": Self.window(turns).map { ["role": $0.role.rawValue, "text": $0.text] }
        ]
        if let place { body["place"] = String(place.prefix(80)) }

        var request = URLRequest(url: try url("/api/ai/chat"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let answer: Answer = try await send(request)
        return answer.answer
    }

    /// Gli ultimi messaggi, a partire da una domanda: il backend ne accetta 11
    /// e il primo deve essere dell'utente.
    static func window(_ turns: [ChatTurn], limit: Int = 11) -> [ChatTurn] {
        Array(turns.suffix(limit).drop(while: { $0.role == .assistant }))
    }

    private func url(_ path: String) throws -> URL {
        guard let url = URL(string: "\(AppConfig.apiBaseURL)\(path)") else { throw APIError.invalidURL }
        return url
    }

    private func send<T: Decodable>(_ original: URLRequest) async throws -> T {
        var request = original
        // Poco più dei 60 secondi della funzione sul server.
        request.timeoutInterval = 65

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch let error as URLError where error.code == .timedOut {
            throw ClaudeError.timeout
        }

        guard let http = response as? HTTPURLResponse else { throw ClaudeError.unavailable }
        guard (200...299).contains(http.statusCode) else {
            let code = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.code
            throw ClaudeError.from(status: http.statusCode, code: code)
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}

/// I testi della località visualizzata.
///
/// Condiviso perché lo leggono la tab «Oggi» e il foglio delle allerte, che si
/// apre anche da una notifica.
@MainActor
final class BriefingStore: ObservableObject {
    static let shared = BriefingStore()

    @Published private(set) var isEnabled = false
    @Published private(set) var isLoading = false
    @Published private(set) var briefing: Briefing?

    private var place: String?

    private init() {}

    /// Un errore qui non si mostra: la previsione c'è comunque, e al posto del
    /// testo non compare niente.
    func load(lat: Double, lon: Double) async {
        let requested = String(format: "%.2f,%.2f", lat, lon)
        // Il testo di un'altra città non deve restare sotto il nuovo nome.
        if place != requested { briefing = nil }
        place = requested

        if !isEnabled {
            isEnabled = (try? await ClaudeService.shared.isEnabled()) ?? false
        }
        guard isEnabled, place == requested, !Task.isCancelled else { return }

        isLoading = true
        let result = try? await ClaudeService.shared.briefing(lat: lat, lon: lon)
        // Nel frattempo la località può essere cambiata: decide la richiesta nuova.
        guard place == requested, !Task.isCancelled else { return }
        isLoading = false
        // Anche se manca: accanto a una previsione nuova il racconto di ieri
        // sembrerebbe quello di oggi.
        briefing = result
    }

    func alert(_ id: String) -> BriefingAlert? {
        briefing?.alerts.first { $0.id == id }
    }
}

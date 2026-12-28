import XCTest
@testable import smart_meteo

/// I testi di Claude: decodifica, errori e finestra della conversazione.
final class BriefingTests: XCTestCase {

    private func decode(_ json: String) throws -> Briefing {
        try JSONDecoder().decode(Briefing.self, from: Data(json.utf8))
    }

    private func period(prob: String = "80", gust: String = "55", reasons: String = "[\"la pioggia è in bilico\"]") -> String {
        """
        {"id":"1-mattina","label":"Domani, mattina","from":"2026-12-29T06:00","to":"2026-12-29T12:00",
         "temp_min":3.4,"temp_max":8.6,"temp_band":null,"precipitation_prob":\(prob),"gust_kmh":\(gust),
         "confidence":"media","reasons":\(reasons),"text":"Pioggia."}
        """
    }

    func testDecodesTheFullResponse() throws {
        let briefing = try decode("""
        {"generated_at":"2026-12-28T10:00:00Z","title":"Grigio","day":"Nuvole.","comparison":"Nella norma.",
         "reliability":"Buona.","periods":[\(period())],"air":"Buona.","sources":"Concordi.",
         "alerts":[{"id":"x","explanation":"Vento.","advice":"Attenzione."}],
         "normal":{"period":"1991-2020","years":30,"temp_max":8.1,"temp_min":1.2,"wet_days_percent":null}}
        """)
        XCTAssertEqual(briefing.periods.first?.tempMax, 8.6)
        XCTAssertEqual(briefing.normal?.tempMin, 1.2)
        XCTAssertEqual(briefing.alerts.first?.advice, "Attenzione.")
    }

    func testDecodesWhenEverythingOptionalIsNull() throws {
        let briefing = try decode("""
        {"generated_at":"2026-12-28T10:00:00Z","title":"Grigio","day":"Nuvole.","comparison":null,
         "reliability":"Buona.","periods":[\(period(prob: "null", gust: "null", reasons: "[]"))],
         "air":null,"sources":null,"alerts":[],"normal":null}
        """)
        let row = try XCTUnwrap(briefing.periods.first)
        XCTAssertFalse(BriefingText.numbers(row).contains("pioggia"))
        XCTAssertNil(BriefingText.reasons(row))
    }

    func testErrorCodes() {
        XCTAssertEqual(ClaudeError.from(status: 429, code: "daily_limit"), .dailyLimit)
        XCTAssertEqual(ClaudeError.from(status: 401, code: nil), .sessionExpired)
        // Il timeout della piattaforma non passa dal nostro codice.
        XCTAssertEqual(ClaudeError.from(status: 504, code: nil), .timeout)
        XCTAssertEqual(ClaudeError.from(status: 502, code: nil), .unavailable)
    }

    func testTheWindowAlwaysStartsWithAQuestion() {
        let turns = (0..<14).map { ChatTurn(role: $0.isMultiple(of: 2) ? .user : .assistant, text: "\($0)") }
        let window = ClaudeService.window(turns + [ChatTurn(role: .user, text: "ultima")])
        XCTAssertLessThanOrEqual(window.count, 11)
        XCTAssertEqual(window.first?.role, .user)
        XCTAssertEqual(window.last?.text, "ultima")
    }
}

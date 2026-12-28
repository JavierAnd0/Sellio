import Foundation
import Testing
@testable import Sellio

@Suite struct LinksTests {
    private let production = AppConfig(
        apiBaseURL: URL(string: "https://app.sellio.co")!,
        supabaseURL: URL(string: "https://ref.supabase.co")!,
        supabaseAnonKey: "anon"
    )

    @Test func legalPagesLiveOnTheWebThatServesThem() {
        // apps/web publica /terms y /privacy en el mismo dominio que la API.
        #expect(production.termsURL.absoluteString == "https://app.sellio.co/terms")
        #expect(production.privacyURL.absoluteString == "https://app.sellio.co/privacy")
    }

    @Test func legalPagesFollowTheConfiguredServer() {
        let local = AppConfig(
            apiBaseURL: URL(string: "http://localhost:3000")!,
            supabaseURL: URL(string: "http://127.0.0.1:54321")!,
            supabaseAnonKey: "test"
        )
        #expect(local.termsURL.absoluteString == "http://localhost:3000/terms")
        #expect(local.privacyURL.absoluteString == "http://localhost:3000/privacy")
    }

    @Test func registerConsentLinksBothPages() {
        let text = Links.registerConsent(terms: production.termsURL, privacy: production.privacyURL)
        #expect(String(text.characters) == "Al crear tu cuenta aceptas los Términos y la Política de privacidad.")

        let links = text.runs.compactMap { run in run.link.map { (String(text[run.range].characters), $0) } }
        #expect(links.count == 2)
        #expect(links.first?.0 == "Términos")
        #expect(links.first?.1 == production.termsURL)
        #expect(links.last?.0 == "Política de privacidad")
        #expect(links.last?.1 == production.privacyURL)
    }
}

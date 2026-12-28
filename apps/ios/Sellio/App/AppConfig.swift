import Foundation

/// Valores de entorno que las xcconfig pasan al Info.plist (API_BASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY).
struct AppConfig: Sendable {
    let apiBaseURL: URL
    let supabaseURL: URL
    let supabaseAnonKey: String

    /// Raíz de la API móvil: `API_BASE_URL + /api/mobile/v1`.
    var mobileAPIURL: URL { apiBaseURL.appendingPathComponent("api/mobile/v1") }

    /// Página de la web que pinta la vista previa de la tarjeta para el builder (`/embed/card-preview`).
    var cardPreviewURL: URL { apiBaseURL.appendingPathComponent("embed/card-preview") }

    /// Póster QR imprimible de una tarjeta (`/embed/qr-poster/{id}`); se pide con el token de la sesión.
    func qrPosterURL(cardId: String) -> URL {
        apiBaseURL.appendingPathComponent("embed/qr-poster").appendingPathComponent(cardId)
    }

    /// Términos y condiciones (`/terms` de la web). App Review exige que el enlace funcione.
    var termsURL: URL { apiBaseURL.appendingPathComponent("terms") }

    /// Política de tratamiento de datos (`/privacy` de la web). Es la misma URL de la ficha de App Store Connect.
    var privacyURL: URL { apiBaseURL.appendingPathComponent("privacy") }

    init(apiBaseURL: URL, supabaseURL: URL, supabaseAnonKey: String) {
        self.apiBaseURL = apiBaseURL
        self.supabaseURL = supabaseURL
        self.supabaseAnonKey = supabaseAnonKey
    }

    init(info: [String: Any]) throws {
        func url(_ key: String) throws -> URL {
            if let text = info[key] as? String, text.contains("REPLACE_WITH") { throw ConfigError.placeholder(key) }
            guard let text = info[key] as? String, let url = URL(string: text), url.scheme != nil, url.host != nil else {
                throw ConfigError.invalid(key)
            }
            return url
        }
        if let anon = info["SUPABASE_ANON_KEY"] as? String, anon.contains("REPLACE_WITH") {
            throw ConfigError.placeholder("SUPABASE_ANON_KEY")
        }
        guard let anon = info["SUPABASE_ANON_KEY"] as? String, !anon.isEmpty else {
            throw ConfigError.invalid("SUPABASE_ANON_KEY")
        }
        self.init(apiBaseURL: try url("API_BASE_URL"), supabaseURL: try url("SUPABASE_URL"), supabaseAnonKey: anon)
    }

    enum ConfigError: Error, CustomStringConvertible {
        case invalid(String)
        case placeholder(String)
        var description: String {
            switch self {
            case .invalid(let key): "Config inválida: \(key). Revisa apps/ios/Config (README)."
            case .placeholder(let key): "\(key) todavía tiene el valor de ejemplo (REPLACE_WITH_…). Créalo en apps/ios/Config/Debug.local.xcconfig (ver README)."
            }
        }
    }

    static func load(bundle: Bundle = .main) -> AppConfig {
        do {
            return try AppConfig(info: bundle.infoDictionary ?? [:])
        } catch {
            // El host de tests arranca la app sin Debug.local.xcconfig: ahí se usa una config de mentira.
            if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil {
                return AppConfig(
                    apiBaseURL: URL(string: "http://localhost:3000")!,
                    supabaseURL: URL(string: "http://127.0.0.1:54321")!,
                    supabaseAnonKey: "test"
                )
            }
            fatalError("\(error)")
        }
    }
}

/// Páginas públicas de la web que la app abre en el navegador. Salen de `API_BASE_URL`, el mismo dominio
/// que sirve `apps/web` (`/terms` y `/privacy`), así que no pueden apuntar a una página que no existe.
enum Links {
    private static let config = AppConfig.load()
    static var terms: URL { config.termsURL }
    static var privacy: URL { config.privacyURL }

    /// «Al crear tu cuenta aceptas los Términos y la Política de privacidad», con los dos enlaces.
    /// Se arma como `AttributedString` para que los enlaces no dependan del markdown de `Text` y se puedan probar.
    static func registerConsent(terms: URL = Links.terms, privacy: URL = Links.privacy) -> AttributedString {
        var termsLink = AttributedString("Términos")
        termsLink.link = terms
        var privacyLink = AttributedString("Política de privacidad")
        privacyLink.link = privacy
        return AttributedString("Al crear tu cuenta aceptas los ") + termsLink
            + AttributedString(" y la ") + privacyLink + AttributedString(".")
    }
}

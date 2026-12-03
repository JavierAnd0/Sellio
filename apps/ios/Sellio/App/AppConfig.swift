import Foundation

/// Valores de entorno que las xcconfig pasan al Info.plist (API_BASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY).
struct AppConfig: Sendable {
    let apiBaseURL: URL
    let supabaseURL: URL
    let supabaseAnonKey: String

    /// Raíz de la API móvil: `API_BASE_URL + /api/mobile/v1`.
    var mobileAPIURL: URL { apiBaseURL.appendingPathComponent("api/mobile/v1") }

    init(apiBaseURL: URL, supabaseURL: URL, supabaseAnonKey: String) {
        self.apiBaseURL = apiBaseURL
        self.supabaseURL = supabaseURL
        self.supabaseAnonKey = supabaseAnonKey
    }

    init(info: [String: Any]) throws {
        func url(_ key: String) throws -> URL {
            guard let text = info[key] as? String, let url = URL(string: text), url.scheme != nil, url.host != nil else {
                throw ConfigError.invalid(key)
            }
            return url
        }
        guard let anon = info["SUPABASE_ANON_KEY"] as? String, !anon.isEmpty else {
            throw ConfigError.invalid("SUPABASE_ANON_KEY")
        }
        self.init(apiBaseURL: try url("API_BASE_URL"), supabaseURL: try url("SUPABASE_URL"), supabaseAnonKey: anon)
    }

    enum ConfigError: Error, CustomStringConvertible {
        case invalid(String)
        var description: String {
            switch self {
            case .invalid(let key): "Config inválida: \(key). Revisa apps/ios/Config (README)."
            }
        }
    }

    static func load(bundle: Bundle = .main) -> AppConfig {
        do {
            return try AppConfig(info: bundle.infoDictionary ?? [:])
        } catch {
            fatalError("\(error)")
        }
    }
}

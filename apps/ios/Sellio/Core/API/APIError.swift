import Foundation

/// Error de la API móvil: `{ "error": { "code", "message", "field"? } }`.
/// `message` viene en español y se puede mostrar tal cual.
struct APIError: Error, Decodable, Equatable, Sendable {
    let code: String
    let message: String
    let field: String?

    init(code: String, message: String, field: String? = nil) {
        self.code = code
        self.message = message
        self.field = field
    }

    static let unauthorized = APIError(code: "unauthorized", message: "Tu sesión venció. Ingresa de nuevo.")
    static let network = APIError(code: "network", message: "No pudimos conectarnos. Revisa tu internet e intenta de nuevo.")
    static let server = APIError(code: "server_error", message: "Algo salió mal de nuestro lado. Intenta de nuevo en un momento.")

    var isUnauthorized: Bool { code == Self.unauthorized.code }
}

extension APIError: LocalizedError {
    var errorDescription: String? { message }
}

/// Sobre `{ "error": {...} }` de las respuestas no exitosas.
struct APIErrorEnvelope: Decodable {
    let error: APIError
}

import Foundation
import Supabase

protocol AuthServiceProtocol: Sendable {
    /// Hay una sesión guardada en el Keychain (no valida el token contra el servidor).
    func hasStoredSession() async -> Bool
    func signIn(email: String, password: String) async throws
    /// Registra con `POST /register`; después hay que verificar el correo con `verify`.
    func signUp(_ input: RegisterInput) async throws
    func verify(email: String, code: String) async throws
    /// Manda un código de confirmación nuevo al correo del registro.
    func resendSignupCode(email: String) async throws
    func sendPasswordReset(email: String) async throws
    /// Token de acceso vigente: la librería lo refresca si hace falta y lo guarda en el Keychain.
    func accessToken() async throws -> String
    func signOut() async
}

final class AuthService: AuthServiceProtocol {
    private let supabase: SupabaseClient
    private let publicAPI: APIClientProtocol
    private let resetRedirect: URL

    /// - Parameter publicAPI: cliente para rutas sin token (registro).
    init(config: AppConfig, publicAPI: APIClientProtocol) {
        self.supabase = SupabaseClient(
            supabaseURL: config.supabaseURL,
            supabaseKey: config.supabaseAnonKey,
            options: SupabaseClientOptions(auth: .init(emitLocalSessionAsInitialSession: true))
        )
        self.publicAPI = publicAPI
        self.resetRedirect = config.apiBaseURL.appendingPathComponent("reset-password")
    }

    func hasStoredSession() async -> Bool {
        supabase.auth.currentSession != nil
    }

    func signIn(email: String, password: String) async throws {
        try await supabase.auth.signIn(email: email, password: password)
    }

    func signUp(_ input: RegisterInput) async throws {
        _ = try await publicAPI.send(.register(input))
    }

    func verify(email: String, code: String) async throws {
        try await supabase.auth.verifyOTP(email: email, token: code, type: .signup)
    }

    func resendSignupCode(email: String) async throws {
        try await supabase.auth.resend(email: email, type: .signup)
    }

    func sendPasswordReset(email: String) async throws {
        try await supabase.auth.resetPasswordForEmail(email, redirectTo: resetRedirect)
    }

    func accessToken() async throws -> String {
        do {
            return try await supabase.auth.session.accessToken
        } catch {
            throw Self.classify(error)
        }
    }

    /// Distingue "la sesión ya no sirve" de "no pude llegar al servidor".
    static func classify(_ error: Error) -> TokenError {
        if let authError = error as? AuthError {
            switch authError {
            case .sessionMissing:
                return .noSession
            case .api(_, _, _, let response):
                // 400/401/403/404 del servidor de auth = refresh token inválido, usado o revocado. 5xx/429 = reintentable.
                return [400, 401, 403, 404].contains(response.statusCode) ? .rejected : .transport(error)
            default:
                return .transport(error)
            }
        }
        return .transport(error)
    }

    func signOut() async {
        // Si falla (sin red) igual se cierra la sesión local: supabase-swift borra el Keychain al salir.
        try? await supabase.auth.signOut()
    }
}

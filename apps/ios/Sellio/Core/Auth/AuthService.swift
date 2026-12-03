import Foundation
import Supabase

protocol AuthServiceProtocol: Sendable {
    /// Hay una sesión guardada en el Keychain (no valida el token contra el servidor).
    func hasStoredSession() async -> Bool
    func signIn(email: String, password: String) async throws
    /// Registra con `POST /register`; después hay que verificar el correo con `verify`.
    func signUp(_ input: RegisterInput) async throws
    func verify(email: String, code: String) async throws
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

    func sendPasswordReset(email: String) async throws {
        try await supabase.auth.resetPasswordForEmail(email, redirectTo: resetRedirect)
    }

    func accessToken() async throws -> String {
        try await supabase.auth.session.accessToken
    }

    func signOut() async {
        try? await supabase.auth.signOut()
    }
}

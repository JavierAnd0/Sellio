#if DEBUG
import Foundation

/// Datos falsos para los `#Preview` de las pantallas de acceso.
struct PreviewAuth: AuthServiceProtocol {
    func hasStoredSession() async -> Bool { false }
    func signIn(email: String, password: String) async throws {}
    func signUp(_ input: RegisterInput) async throws {}
    func verify(email: String, code: String) async throws {}
    func resendSignupCode(email: String) async throws {}
    func sendPasswordReset(email: String) async throws {}
    func accessToken() async throws -> String { "preview" }
    func signOut() async {}
}

struct PreviewAPI: APIClientProtocol {
    func send<R: Decodable>(_ endpoint: Endpoint<R>) async throws -> R { throw APIError.network }
}

@MainActor
enum PreviewSession {
    static func make() -> SessionStore { SessionStore(auth: PreviewAuth(), api: PreviewAPI()) }
}
#endif

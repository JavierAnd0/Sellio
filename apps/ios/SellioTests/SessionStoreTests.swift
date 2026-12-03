import Auth
import Foundation
import Testing
@testable import Sellio

@MainActor
final class FakeAuth: AuthServiceProtocol {
    var storedSession = true
    var signOutCalls = 0
    func hasStoredSession() async -> Bool { storedSession }
    func signIn(email: String, password: String) async throws { storedSession = true }
    func signUp(_ input: RegisterInput) async throws {}
    func verify(email: String, code: String) async throws {}
    func resendSignupCode(email: String) async throws {}
    func sendPasswordReset(email: String) async throws {}
    func accessToken() async throws -> String { "token" }
    func signOut() async { signOutCalls += 1; storedSession = false }
}

final class FakeAPI: APIClientProtocol, @unchecked Sendable {
    var result: Result<Me, APIError>
    init(_ result: Result<Me, APIError>) { self.result = result }

    func send<R: Decodable>(_ e: Endpoint<R>) async throws -> R {
        switch result {
        case .success(let me):
            guard let value = me as? R else { throw APIError(code: "server_error", message: "tipo inesperado") }
            return value
        case .failure(let error):
            throw error
        }
    }
}

@MainActor
@Suite struct SessionStoreTests {
    func loadMe() throws -> Me { try JSONDecoder.sellio.decode(Me.self, from: fixture("me")) }

    @Test func startsLoading() {
        let store = SessionStore(auth: FakeAuth(), api: FakeAPI(.failure(APIError(code: "x", message: "x"))))
        #expect(store.state == .loading)
    }

    @Test func bootstrapWithoutSessionIsSignedOut() async throws {
        let auth = FakeAuth(); auth.storedSession = false
        let store = SessionStore(auth: auth, api: FakeAPI(.success(try loadMe())))
        await store.bootstrap()
        #expect(store.state == .signedOut(notice: nil))
    }

    @Test func bootstrapWithSessionLoadsMe() async throws {
        let me = try loadMe()
        let store = SessionStore(auth: FakeAuth(), api: FakeAPI(.success(me)))
        await store.bootstrap()
        #expect(store.state == .signedIn(me))
    }

    @Test func bootstrapFailureSignsOutLocallyWithMessage() async throws {
        let auth = FakeAuth()
        let api = FakeAPI(.failure(APIError(code: "forbidden", message: "No encontramos tu negocio.")))
        let store = SessionStore(auth: auth, api: api)
        await store.bootstrap()
        #expect(store.state == .signedOut(notice: "No encontramos tu negocio."))
        #expect(auth.signOutCalls == 1)
    }

    @Test func bootstrapUnauthorizedShowsExpiredNotice() async throws {
        let store = SessionStore(auth: FakeAuth(), api: FakeAPI(.failure(APIError(code: "unauthorized", message: "x"))))
        await store.bootstrap()
        #expect(store.state == .signedOut(notice: SessionStore.expiredNotice))
        #expect(SessionStore.expiredNotice == "Tu sesión venció. Ingresa de nuevo.")
    }

    @Test func signOutClearsSessionAndKeepsNotice() async throws {
        let auth = FakeAuth()
        let store = SessionStore(auth: auth, api: FakeAPI(.success(try loadMe())))
        await store.bootstrap()
        await store.signOut(notice: SessionStore.expiredNotice)
        #expect(store.state == .signedOut(notice: "Tu sesión venció. Ingresa de nuevo."))
        #expect(auth.signOutCalls == 1)
    }

    @Test func refreshMeFailureKeepsSignedInState() async throws {
        let me = try loadMe()
        let api = FakeAPI(.success(me))
        let store = SessionStore(auth: FakeAuth(), api: api)
        await store.bootstrap()
        api.result = .failure(APIError(code: "network", message: "Sin conexión"))
        await store.refreshMe()
        #expect(store.state == .signedIn(me))
    }

    @Test func refreshMeAfterSignInMovesToSignedIn() async throws {
        let auth = FakeAuth(); auth.storedSession = false
        let me = try loadMe()
        let store = SessionStore(auth: auth, api: FakeAPI(.success(me)))
        await store.bootstrap()
        await store.refreshMe()
        #expect(store.state == .signedIn(me))
    }

    @Test func needsVerificationState() {
        let store = SessionStore(auth: FakeAuth(), api: FakeAPI(.failure(APIError(code: "x", message: "x"))))
        store.requireVerification(email: "a@b.co")
        #expect(store.state == .needsVerification(email: "a@b.co"))
    }

    @Test func signOutIsIdempotent() async throws {
        let auth = FakeAuth()
        let store = SessionStore(auth: auth, api: FakeAPI(.success(try loadMe())))
        await store.bootstrap()
        await store.signOut(notice: SessionStore.expiredNotice)
        await store.signOut(notice: "otro aviso")
        #expect(auth.signOutCalls == 1)
        #expect(store.state == .signedOut(notice: SessionStore.expiredNotice))
    }

    @Test func staleUnauthorizedDoesNotSignOutFreshSession() async throws {
        let auth = FakeAuth(); auth.storedSession = false
        let me = try loadMe()
        let store = SessionStore(auth: auth, api: FakeAPI(.success(me)))
        await store.bootstrap()
        let stale = store.generation // un 401 detectado en la sesión anterior
        await store.refreshMe()      // el usuario inicia sesión de nuevo
        await store.expireSession(ifGeneration: stale)
        #expect(store.state == .signedIn(me))
        #expect(auth.signOutCalls == 0)
    }

    @Test func unauthorizedWhileRefreshingSignsOutWithExpiredNotice() async throws {
        let api = FakeAPI(.success(try loadMe()))
        let auth = FakeAuth()
        let store = SessionStore(auth: auth, api: api)
        await store.bootstrap()
        api.result = .failure(APIError.unauthorized)
        await store.refreshMe()
        #expect(store.state == .signedOut(notice: SessionStore.expiredNotice))
        #expect(auth.signOutCalls == 1)
    }
}

extension SessionStoreTests {
    @Test func signInThenMeFailsOfflineClosesFreshSessionWithNotice() async throws {
        let auth = FakeAuth(); auth.storedSession = false
        let store = SessionStore(auth: auth, api: FakeAPI(.failure(APIError.network)))
        await store.bootstrap()
        try await auth.signIn(email: "a@b.co", password: "x")
        await store.refreshMe()
        #expect(auth.signOutCalls == 1)
        #expect(auth.storedSession == false)
        #expect(store.state == .signedOut(notice: APIError.network.message))
    }

    @Test func signInThenMe401ClosesFreshSessionWithExpiredNotice() async throws {
        let auth = FakeAuth(); auth.storedSession = false
        let store = SessionStore(auth: auth, api: FakeAPI(.failure(APIError.unauthorized)))
        await store.bootstrap()
        try await auth.signIn(email: "a@b.co", password: "x")
        await store.refreshMe()
        #expect(auth.signOutCalls == 1)
        #expect(store.state == .signedOut(notice: SessionStore.expiredNotice))
    }
}

@Suite struct AuthAndConfigTests {
    private func api(_ status: Int) -> AuthError {
        let response = HTTPURLResponse(url: URL(string: "https://x.test")!, statusCode: status, httpVersion: nil, headerFields: nil)!
        return .api(message: "m", errorCode: .unknown, underlyingData: Data(), underlyingResponse: response)
    }

    @Test(arguments: [400, 401]) func rejectedStatuses(status: Int) {
        guard case .rejected = AuthService.classify(api(status)) else { Issue.record("\(status) debió ser rejected"); return }
    }

    @Test(arguments: [429, 500]) func transportStatuses(status: Int) {
        guard case .transport = AuthService.classify(api(status)) else { Issue.record("\(status) debió ser transport"); return }
    }

    @Test func classifiesSupabaseErrors() {
        guard case .noSession = AuthService.classify(AuthError.sessionMissing) else { Issue.record("sessionMissing"); return }
        guard case .transport = AuthService.classify(URLError(.notConnectedToInternet)) else { Issue.record("URLError"); return }
    }

    @Test func rejectsPlaceholderConfig() {
        let info: [String: Any] = [
            "API_BASE_URL": "http://localhost:3000", "SUPABASE_URL": "http://127.0.0.1:54321",
            "SUPABASE_ANON_KEY": "REPLACE_WITH_LOCAL_ANON_KEY",
        ]
        #expect(throws: AppConfig.ConfigError.self) { try AppConfig(info: info) }
        var ok = info; ok["SUPABASE_ANON_KEY"] = "abc"
        #expect(throws: Never.self) { try AppConfig(info: ok) }
    }
}

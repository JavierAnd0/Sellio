import Foundation
import Observation

/// Estado de sesión de la app. La raíz de la UI se decide a partir de `state`.
@MainActor
@Observable
final class SessionStore {
    enum State: Equatable {
        case loading
        case signedOut(notice: String?)
        case needsVerification(email: String)
        case signedIn(Me)
    }

    static let expiredNotice = "Tu sesión venció. Ingresa de nuevo."

    private(set) var state: State = .loading {
        didSet { generation &+= 1 }
    }

    /// Cambia con cada transición de estado; sirve para descartar respuestas o avisos de una sesión anterior.
    @ObservationIgnored private(set) var generation = 0

    @ObservationIgnored private var signOutInFlight = false
    @ObservationIgnored private let auth: AuthServiceProtocol
    @ObservationIgnored private let api: APIClientProtocol

    init(auth: AuthServiceProtocol, api: APIClientProtocol) {
        self.auth = auth
        self.api = api
    }

    /// Arranque en frío: sin sesión guardada va a login; con sesión, `GET /me` decide.
    func bootstrap() async {
        guard await auth.hasStoredSession() else {
            state = .signedOut(notice: nil)
            return
        }
        await loadMe(signOutOnFailure: true)
    }

    /// Cierra la sesión (la local y la de Supabase) y deja un aviso opcional para el login.
    /// Idempotente: `auth.signOut()` corre una sola vez por sesión viva. Si la UI ya estaba en login pero
    /// hay una sesión recién creada (inicio de sesión cuya carga de `/me` falló), igual se cierra y se muestra el aviso.
    func signOut(notice: String?) async {
        guard !signOutInFlight else { return }
        signOutInFlight = true
        defer { signOutInFlight = false }

        let hasSession = await auth.hasStoredSession()
        if case .signedOut = state, !hasSession { return }
        state = .signedOut(notice: notice)
        if hasSession { await auth.signOut() }
    }

    /// La API respondió 401. Solo cierra si no cambió la sesión desde que se detectó (`generation`).
    func expireSession(ifGeneration expected: Int) async {
        guard generation == expected else { return }
        await signOut(notice: Self.expiredNotice)
    }

    /// Vuelve a pedir `/me`. Si ya hay sesión y falla por red, conserva el estado actual.
    func refreshMe() async {
        await loadMe(signOutOnFailure: !isSignedIn)
    }

    /// `false` si al pasar a verificar no se pudo mandar el código (la pantalla deja reenviar sin esperar).
    @ObservationIgnored private(set) var verificationCodeSent = true

    /// Tras registrarse: falta confirmar el correo.
    func requireVerification(email: String, codeSent: Bool = true) {
        verificationCodeSent = codeSent
        state = .needsVerification(email: email)
    }

    private var isSignedIn: Bool {
        if case .signedIn = state { return true }
        return false
    }

    private func loadMe(signOutOnFailure: Bool) async {
        let started = generation
        do {
            let me = try await api.send(.me)
            guard generation == started else { return } // la sesión cambió mientras tanto
            state = .signedIn(me)
        } catch let error as APIError where error.isUnauthorized {
            await expireSession(ifGeneration: started)
        } catch let error as APIError {
            guard signOutOnFailure, generation == started else { return }
            await signOut(notice: error.message)
        } catch {
            guard signOutOnFailure, generation == started else { return }
            await signOut(notice: APIError.network.message)
        }
    }
}

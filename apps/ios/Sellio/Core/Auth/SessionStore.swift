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

    private(set) var state: State = .loading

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
    func signOut(notice: String?) async {
        await auth.signOut()
        state = .signedOut(notice: notice)
    }

    /// Vuelve a pedir `/me`. Si ya hay sesión y falla por red, conserva el estado actual.
    func refreshMe() async {
        await loadMe(signOutOnFailure: !isSignedIn)
    }

    /// Tras registrarse: falta confirmar el correo.
    func requireVerification(email: String) {
        state = .needsVerification(email: email)
    }

    private var isSignedIn: Bool {
        if case .signedIn = state { return true }
        return false
    }

    private func loadMe(signOutOnFailure: Bool) async {
        do {
            state = .signedIn(try await api.send(.me))
        } catch let error as APIError where error.isUnauthorized {
            await signOut(notice: Self.expiredNotice)
        } catch let error as APIError {
            if signOutOnFailure { await signOut(notice: error.message) }
        } catch {
            if signOutOnFailure { await signOut(notice: APIError.network.message) }
        }
    }
}

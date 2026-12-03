import SwiftUI

@main
struct SellioApp: App {
    @State private var session: SessionStore

    init() {
        let config = AppConfig.load()
        // El cliente necesita al store (401 → cerrar sesión) y el store al cliente: se enlazan con un relevo.
        let relay = UnauthorizedRelay()
        let publicAPI = APIClient(
            baseURL: config.mobileAPIURL,
            tokenProvider: { throw TokenError.noSession },
            onUnauthorized: {}
        )
        let auth = AuthService(config: config, publicAPI: publicAPI)
        let api = APIClient(
            baseURL: config.mobileAPIURL,
            tokenProvider: { try await auth.accessToken() },
            onUnauthorized: { relay.fire() }
        )
        let store = SessionStore(auth: auth, api: api)
        relay.store = store
        _session = State(initialValue: store)
    }

    var body: some Scene {
        WindowGroup {
            // Placeholder: la Task 9 lo reemplaza por el RootRouter.
            ZStack {
                Theme.bg.ignoresSafeArea()
                Text("Sellio")
                    .font(Theme.display(34))
                    .foregroundStyle(Theme.fg)
            }
            .preferredColorScheme(.dark)
            .task { await session.bootstrap() }
        }
    }
}

/// Une `APIClient.onUnauthorized` con `SessionStore.signOut`.
@MainActor
private final class UnauthorizedRelay {
    weak var store: SessionStore?

    func fire() {
        guard let store else { return }
        // La generación se lee ya (en MainActor): si antes de que corra la Task hay un inicio de sesión nuevo, no la cierra.
        let generation = store.generation
        Task { await store.expireSession(ifGeneration: generation) }
    }
}

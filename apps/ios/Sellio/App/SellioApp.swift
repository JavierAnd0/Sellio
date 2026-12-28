import SwiftUI

@main
struct SellioApp: App {
    @State private var session: SessionStore
    private let auth: AuthServiceProtocol
    private let api: APIClientProtocol
    private let store: StoreServiceProtocol
    /// Escucha de `Transaction.updates` durante toda la vida de la app.
    private let transactionListener: Task<Void, Never>?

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
        self.auth = auth
        self.api = api
        // Sin sesión guardada no hay con qué activar la compra: queda sin terminar para el próximo arranque.
        // Si la escucha activa una compra (Ask to Buy, reintento, renovación), se refresca `/me` para que la UI la vea.
        let storeService = StoreService(
            api: api,
            canSync: { await auth.hasStoredSession() },
            onSynced: { [weak store] in await store?.refreshMe() }
        )
        self.store = storeService
        // El host de los tests no escucha: las transacciones de SKTestSession son de cada test.
        // Las pruebas de UI tampoco: no hay sesión ni servidor.
        let environment = ProcessInfo.processInfo.environment
        let isTestHost = environment["XCTestConfigurationFilePath"] != nil || environment["SELLIO_UI_TEST"] == "1"
        transactionListener = isTestHost ? nil : storeService.listenForTransactions()
    }

    var body: some Scene {
        WindowGroup {
            #if DEBUG
            if let screen = UITestHarness.screen {
                UITestHarnessView(screen: screen)
            } else {
                root
            }
            #else
            root
            #endif
        }
    }

    private var root: some View {
        RootView(session: session, auth: auth, api: api, store: store)
            .task { await session.bootstrap() }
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

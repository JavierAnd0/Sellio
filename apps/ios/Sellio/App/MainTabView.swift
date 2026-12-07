import SwiftUI

/// Pestañas de la app.
struct MainTabView: View {
    enum Tab: Hashable { case home, cards, stats, plan }

    let trialExpired: Bool
    let businessName: String
    let session: SessionStore
    let api: APIClientProtocol
    /// Token de la sesión: el póster QR lo manda en el primer pedido de la página.
    let token: @Sendable () async throws -> String
    @State private var selection: Tab
    @State private var showingSettings = false
    @State private var home: HomeViewModel
    @State private var stats: StatsViewModel
    @State private var cards: CardsViewModel
    @State private var plan: PlanViewModel

    init(
        trialExpired: Bool, businessName: String, session: SessionStore, api: APIClientProtocol, store: StoreServiceProtocol,
        token: @escaping @Sendable () async throws -> String
    ) {
        self.token = token
        self.trialExpired = trialExpired
        self.businessName = businessName
        self.session = session
        self.api = api
        _selection = State(initialValue: Self.initialTab(trialExpired: trialExpired))
        _home = State(initialValue: HomeViewModel(api: api))
        _stats = State(initialValue: StatsViewModel(api: api))
        _cards = State(initialValue: CardsViewModel(api: api, refreshMe: { [session] in await session.refreshMe() }))
        _plan = State(initialValue: PlanViewModel(store: store, refresh: { [session] in await session.refreshMe() }))
    }

    var body: some View {
        TabView(selection: $selection) {
            HomeView(
                businessName: businessName, model: home,
                capBanner: me.flatMap(HomeViewModel.capBanner(for:)),
                openSettings: { showingSettings = true },
                goToCards: { selection = .cards },
                seePlans: { selection = .plan },
                refreshMe: { [session] in await session.refreshMe() }
            )
            .tag(Tab.home)
            .tabItem { Label("Inicio", systemImage: "house") }

            CardsListView(
                model: cards, env: builderEnvironment, businessName: businessName,
                cardLimit: me?.limits?.cards, posterURL: { Self.config.qrPosterURL(cardId: $0) }, token: token
            )
            .tag(Tab.cards)
            .tabItem { Label("Tarjetas", systemImage: "creditcard") }

            StatsView(model: stats, seePlans: { selection = .plan })
                .tag(Tab.stats)
                .tabItem { Label("Estadísticas", systemImage: "chart.bar") }

            planTab
                .tag(Tab.plan)
                .tabItem { Label("Plan", systemImage: "crown") }
        }
        .tint(Theme.coral)
        .sheet(isPresented: $showingSettings) {
            if let me {
                SettingsView(me: me, session: session, api: api)
                    .presentationCornerRadius(Theme.Radius.sheet)
            }
        }
    }

    @ViewBuilder private var planTab: some View {
        if let me {
            PlanView(me: me, model: plan, banner: trialExpired ? Self.trialBanner : nil)
        } else {
            Theme.bg.ignoresSafeArea()
        }
    }

    private var me: Me? {
        if case .signedIn(let me) = session.state { return me }
        return nil
    }

    /// Nivel de funciones de la sesión (decide qué opciones del builder llevan candado).
    private var tier: Tier {
        if case .signedIn(let me) = session.state { return me.tier }
        return .unknown
    }

    private static let config = AppConfig.load()

    /// Lo que el builder y el detalle necesitan de la sesión. El color es el del negocio (`/me`), nunca el coral
    /// del catálogo: así la tarjeta se ve igual que en la web.
    private var builderEnvironment: BuilderEnvironment {
        BuilderEnvironment(
            tier: tier, previewURL: Self.config.cardPreviewURL, orgName: me?.org.name, logoUrl: me?.org.logoUrl,
            merchantColor: me?.org.primaryColor ?? BuilderEnvironment.fallbackColor, seePlans: { selection = .plan }
        )
    }

    /// La app siempre abre en Inicio: la prueba vencida ya no bloquea nada (el negocio sigue en Gratis).
    static func initialTab(trialExpired: Bool) -> Tab { .home }

    static let trialBanner = PlanViewModel.trialEndedMessage
}

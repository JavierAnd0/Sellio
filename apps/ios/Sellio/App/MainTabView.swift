import SwiftUI

/// Pestañas de la app. Plan sigue vacía: la Task 12 la llena.
struct MainTabView: View {
    enum Tab: Hashable { case home, cards, stats, plan }

    let trialExpired: Bool
    let businessName: String
    let session: SessionStore
    let api: APIClientProtocol
    @State private var selection: Tab
    @State private var showingSettings = false
    @State private var home: HomeViewModel
    @State private var stats: StatsViewModel
    @State private var cards: CardsViewModel

    init(trialExpired: Bool, businessName: String, session: SessionStore, api: APIClientProtocol) {
        self.trialExpired = trialExpired
        self.businessName = businessName
        self.session = session
        self.api = api
        // La prueba vencida lleva directo a Plan.
        _selection = State(initialValue: trialExpired ? .plan : .home)
        _home = State(initialValue: HomeViewModel(api: api))
        _stats = State(initialValue: StatsViewModel(api: api))
        _cards = State(initialValue: CardsViewModel(api: api))
    }

    var body: some View {
        TabView(selection: $selection) {
            HomeView(
                businessName: businessName, model: home,
                openSettings: { showingSettings = true },
                goToCards: { selection = .cards }
            )
            .tag(Tab.home)
            .tabItem { Label("Inicio", systemImage: "house") }

            CardsListView(
                model: cards, tier: tier, businessName: businessName,
                previewURL: Self.previewURL, seePlans: { selection = .plan }
            )
            .tag(Tab.cards)
            .tabItem { Label("Tarjetas", systemImage: "creditcard") }

            StatsView(model: stats, seePlans: { selection = .plan })
                .tag(Tab.stats)
                .tabItem { Label("Estadísticas", systemImage: "chart.bar") }

            placeholder("Plan", banner: trialExpired ? Self.trialBanner : nil).tag(Tab.plan)
                .tabItem { Label("Plan", systemImage: "crown") }
        }
        .tint(Theme.coral)
        .sheet(isPresented: $showingSettings) {
            SettingsPlaceholderView(session: session)
                .presentationCornerRadius(Theme.Radius.sheet)
        }
    }

    /// Nivel de funciones de la sesión (decide qué opciones del builder llevan candado).
    private var tier: Tier {
        if case .signedIn(let me) = session.state { return me.tier }
        return .unknown
    }

    private static let previewURL = AppConfig.load().cardPreviewURL

    static let trialBanner = "Tu prueba gratuita terminó. Elige un plan para seguir creando tarjetas."

    private func placeholder(_ title: String, banner: String? = nil) -> some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            VStack(spacing: 24) {
                if let banner {
                    Text(banner)
                        .font(Theme.body(.body, weight: .medium))
                        .foregroundStyle(Theme.fg)
                        .padding(16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.surfaceRaised, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
                        .padding(.horizontal, 20)
                }
                EmptyState(title: title, message: "Muy pronto.")
            }
        }
    }
}

/// Provisional hasta que la Task 12 ponga los Ajustes reales.
private struct SettingsPlaceholderView: View {
    let session: SessionStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            VStack(spacing: 24) {
                Text("Ajustes").font(Theme.display(22)).foregroundStyle(Theme.fg)
                Button("Cerrar sesión") {
                    dismiss()
                    Task { await session.signOut(notice: nil) }
                }
                .font(Theme.body(.body, weight: .medium))
                .foregroundStyle(Theme.coral)
                .frame(minHeight: 44)
            }
        }
        .presentationDetents([.medium])
    }
}

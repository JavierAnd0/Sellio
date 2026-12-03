import SwiftUI

/// Pestañas de la app. Por ahora vacías: las Tasks 10 a 12 las llenan (Inicio, Tarjetas, Analíticas, Plan).
struct MainTabView: View {
    enum Tab: Hashable { case home, cards, analytics, plan }

    let trialExpired: Bool
    let session: SessionStore
    @State private var selection: Tab

    init(trialExpired: Bool, session: SessionStore) {
        self.trialExpired = trialExpired
        self.session = session
        // La prueba vencida lleva directo a Plan.
        _selection = State(initialValue: trialExpired ? .plan : .home)
    }

    var body: some View {
        TabView(selection: $selection) {
            placeholder("Inicio", systemImage: "house").tag(Tab.home)
                .tabItem { Label("Inicio", systemImage: "house") }
            placeholder("Tarjetas", systemImage: "creditcard").tag(Tab.cards)
                .tabItem { Label("Tarjetas", systemImage: "creditcard") }
            placeholder("Analíticas", systemImage: "chart.bar").tag(Tab.analytics)
                .tabItem { Label("Analíticas", systemImage: "chart.bar") }
            placeholder("Plan", systemImage: "sparkles", showsSignOut: true).tag(Tab.plan)
                .tabItem { Label("Plan", systemImage: "sparkles") }
        }
        .tint(Theme.coral)
    }

    private func placeholder(_ title: String, systemImage: String, showsSignOut: Bool = false) -> some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            VStack(spacing: 24) {
                EmptyState(title: title, message: "Muy pronto.")
                if showsSignOut {
                    // Provisional hasta que la Task 12 ponga "Cerrar sesión" en Plan/Ajustes.
                    Button("Cerrar sesión") { Task { await session.signOut(notice: nil) } }
                        .font(Theme.body(.body, weight: .medium))
                        .foregroundStyle(Theme.coral)
                        .frame(minHeight: 44)
                }
            }
        }
    }
}

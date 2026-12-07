import SwiftUI

/// Qué pantalla raíz corresponde a cada estado de sesión.
enum RootDestination: Equatable {
    case loading
    case welcome(notice: String?)
    case verify(email: String)
    case cashierNotice
    case main(trialExpired: Bool)
}

enum RootRouter {
    /// Función pura: la app no abre la caja, así que un cajero ve un aviso en vez de las pestañas.
    static func destination(for state: SessionStore.State) -> RootDestination {
        switch state {
        case .loading: .loading
        case .signedOut(let notice): .welcome(notice: notice)
        case .needsVerification(let email): .verify(email: email)
        case .signedIn(let me): me.role == .cashier ? .cashierNotice : .main(trialExpired: me.trialExpired)
        }
    }
}

/// Raíz de la UI: cambia de pantalla según `SessionStore.state`.
struct RootView: View {
    let session: SessionStore
    let auth: AuthServiceProtocol
    let api: APIClientProtocol
    let store: StoreServiceProtocol

    private var signedInName: String {
        if case .signedIn(let me) = session.state { return me.org.name }
        return ""
    }

    var body: some View {
        Group {
            switch RootRouter.destination(for: session.state) {
            case .loading:
                LoadingView()
            case .welcome(let notice):
                WelcomeView(auth: auth, session: session, notice: notice)
            case .verify(let email):
                VerifyCodeView(email: email, auth: auth, session: session)
                    .id(email)
            case .cashierNotice:
                CashierNoticeView(session: session)
            case .main(let trialExpired):
                let businessName = signedInName
                MainTabView(
                    trialExpired: trialExpired, businessName: businessName,
                    session: session, api: api, store: store,
                    token: { [auth] in try await auth.accessToken() }
                )
            }
        }
        .preferredColorScheme(.dark)
        .tint(Theme.coral)
        .animation(.easeInOut(duration: 0.2), value: RootRouter.destination(for: session.state))
    }
}

private struct LoadingView: View {
    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            VStack(spacing: 20) {
                SellioLogo(size: .large)
                ProgressView().tint(Theme.coral)
                    .accessibilityLabel("Cargando")
            }
        }
    }
}

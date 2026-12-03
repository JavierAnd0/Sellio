import SwiftUI

private enum AuthRoute: Hashable { case login, register, forgotPassword }

struct WelcomeView: View {
    let auth: AuthServiceProtocol
    let session: SessionStore
    var notice: String?

    @State private var path: [AuthRoute] = []

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                Theme.bg.ignoresSafeArea()
                VStack(alignment: .leading, spacing: 0) {
                    SellioLogo(size: .medium)
                        .padding(.top, 24)
                    Spacer()
                    VStack(alignment: .leading, spacing: 16) {
                        if let notice { FormBanner(text: notice, style: .info) }
                        Text("Tu tarjeta de puntos, desde el bolsillo")
                            .font(Theme.display(38))
                            .foregroundStyle(Theme.fg)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        Text("Crea la tarjeta de tu negocio, mira cómo van tus clientes y entérate de todo desde el celular.")
                            .font(Theme.body(.body))
                            .foregroundStyle(Theme.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer()
                    VStack(spacing: 12) {
                        PrimaryButton(title: "Crear cuenta") { path.append(.register) }
                        SecondaryButton(title: "Ya tengo cuenta") { path.append(.login) }
                    }
                    .padding(.bottom, 16)
                }
                .padding(.horizontal, 24)
            }
            .navigationDestination(for: AuthRoute.self) { route in
                switch route {
                case .login:
                    LoginView(auth: auth, session: session, onForgotPassword: { path.append(.forgotPassword) })
                case .register:
                    RegisterView(auth: auth, session: session)
                case .forgotPassword:
                    ForgotPasswordView(auth: auth)
                }
            }
            .toolbarColorScheme(.dark, for: .navigationBar)
        }
        .tint(Theme.coral)
    }
}

#if DEBUG
#Preview("Bienvenida") {
    WelcomeView(auth: PreviewAuth(), session: PreviewSession.make())
        .preferredColorScheme(.dark)
}

#Preview("Con aviso") {
    WelcomeView(auth: PreviewAuth(), session: PreviewSession.make(), notice: SessionStore.expiredNotice)
        .preferredColorScheme(.dark)
}
#endif

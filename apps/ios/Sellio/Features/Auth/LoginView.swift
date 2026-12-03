import Observation
import SwiftUI

@MainActor
@Observable
final class LoginViewModel {
    var email = ""
    var password = ""
    private(set) var isLoading = false
    private(set) var banner: String?

    @ObservationIgnored private let auth: AuthServiceProtocol
    @ObservationIgnored private let session: SessionStore

    init(auth: AuthServiceProtocol, session: SessionStore) {
        self.auth = auth
        self.session = session
    }

    func submit() async {
        let email = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !email.isEmpty, !password.isEmpty else {
            banner = "Escribe tu email y tu contraseña."
            return
        }
        guard !isLoading else { return }
        isLoading = true
        banner = nil
        defer { isLoading = false }
        do {
            try await auth.signIn(email: email, password: password)
            await session.bootstrap()
        } catch where AuthErrorMessage.isEmailNotConfirmed(error) {
            // Falta confirmar el correo: se manda un código nuevo y se pasa a verificar.
            var codeSent = true
            do { try await auth.resendSignupCode(email: email) } catch { codeSent = false }
            session.requireVerification(email: email, codeSent: codeSent)
        } catch {
            banner = AuthErrorMessage.message(for: error)
        }
    }
}

struct LoginView: View {
    @State private var model: LoginViewModel
    let onForgotPassword: () -> Void
    @State private var focus: Field?

    private enum Field { case email, password }

    init(auth: AuthServiceProtocol, session: SessionStore, onForgotPassword: @escaping () -> Void) {
        _model = State(initialValue: LoginViewModel(auth: auth, session: session))
        self.onForgotPassword = onForgotPassword
    }

    var body: some View {
        AuthScaffold(title: "Ingresa a tu cuenta") {
            VStack(alignment: .leading, spacing: 16) {
                if let banner = model.banner { FormBanner(text: banner) }
                SellioTextField(
                    label: "Email", text: $model.email, kind: .email, contentType: .username,
                    submitLabel: .next, isFocused: binding(.email), onSubmit: { focus = .password }
                )
                SellioTextField(
                    label: "Contraseña", text: $model.password, kind: .password, contentType: .password,
                    submitLabel: .go, isFocused: binding(.password), onSubmit: submit
                )
                TextLinkButton(title: "¿Olvidaste tu contraseña?", action: onForgotPassword)
                PrimaryButton(title: "Ingresar", isLoading: model.isLoading, action: submit)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
    }

    private func submit() { Task { await model.submit() } }

    private func binding(_ field: Field) -> Binding<Bool> {
        Binding(get: { focus == field }, set: { on in
            if on { focus = field } else if focus == field { focus = nil }
        })
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        LoginView(auth: PreviewAuth(), session: PreviewSession.make(), onForgotPassword: {})
    }
    .preferredColorScheme(.dark)
}
#endif

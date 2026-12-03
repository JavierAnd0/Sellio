import Observation
import SwiftUI

@MainActor
@Observable
final class ForgotPasswordViewModel {
    var email = ""
    private(set) var emailError: String?
    private(set) var banner: String?
    private(set) var isLoading = false
    private(set) var sent = false

    @ObservationIgnored private let auth: AuthServiceProtocol

    init(auth: AuthServiceProtocol) { self.auth = auth }

    func clearError() { emailError = nil }

    func submit() async {
        guard !isLoading else { return }
        let email = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = RegisterValidator.isValidEmail(email) ? nil : "Ingresa un email válido"
        banner = nil
        guard emailError == nil else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            try await auth.sendPasswordReset(email: email)
            sent = true
        } catch {
            banner = AuthErrorMessage.message(for: error)
        }
    }
}

struct ForgotPasswordView: View {
    @State private var model: ForgotPasswordViewModel

    init(auth: AuthServiceProtocol) {
        _model = State(initialValue: ForgotPasswordViewModel(auth: auth))
    }

    var body: some View {
        AuthScaffold(
            title: "Recupera tu contraseña",
            subtitle: "Escribe tu email y te mandamos un link para crear una contraseña nueva. El link llega a tu correo y se abre en el navegador."
        ) {
            VStack(alignment: .leading, spacing: 16) {
                if let banner = model.banner { FormBanner(text: banner) }
                if model.sent {
                    FormBanner(text: "Listo. Si ese email tiene cuenta, te enviamos el link. Revisa tu correo (y la carpeta de spam).", style: .info)
                }
                SellioTextField(
                    label: "Email", text: $model.email, error: model.emailError, kind: .email,
                    contentType: .username, submitLabel: .send, onSubmit: submit
                )
                PrimaryButton(title: model.sent ? "Enviar de nuevo" : "Enviar link", isLoading: model.isLoading, action: submit)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: model.email) { model.clearError() }
    }

    private func submit() { Task { await model.submit() } }
}

#if DEBUG
#Preview {
    NavigationStack { ForgotPasswordView(auth: PreviewAuth()) }
        .preferredColorScheme(.dark)
}
#endif

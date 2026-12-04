import Observation
import SwiftUI

@MainActor
@Observable
final class RegisterViewModel {
    var fullName = ""
    var businessName = ""
    var email = ""
    var password = ""
    private(set) var fieldErrors: [RegisterValidator.Field: String] = [:]
    private(set) var banner: String?
    private(set) var isLoading = false

    @ObservationIgnored private let auth: AuthServiceProtocol
    @ObservationIgnored private let session: SessionStore

    init(auth: AuthServiceProtocol, session: SessionStore) {
        self.auth = auth
        self.session = session
    }

    /// Al editar un campo se quita su error: ya no aplica a lo que hay escrito.
    func clearError(_ field: RegisterValidator.Field) {
        fieldErrors[field] = nil
    }

    func submit() async {
        guard !isLoading else { return }
        let input = RegisterInput(
            email: email.trimmingCharacters(in: .whitespacesAndNewlines),
            password: password,
            fullName: fullName.trimmingCharacters(in: .whitespacesAndNewlines),
            businessName: businessName.trimmingCharacters(in: .whitespacesAndNewlines)
        )
        fieldErrors = RegisterValidator.validate(input)
        banner = nil
        guard fieldErrors.isEmpty else { return }

        isLoading = true
        defer { isLoading = false }
        do {
            try await auth.signUp(input)
            session.requireVerification(email: input.email)
        } catch let error as APIError {
            // El servidor ya responde en español; si dice a qué campo corresponde, va debajo de ese campo.
            if let field = error.field.flatMap(RegisterValidator.Field.init(rawValue:)) {
                fieldErrors[field] = error.message
            } else {
                banner = error.message
            }
        } catch {
            banner = AuthErrorMessage.message(for: error)
        }
    }
}

struct RegisterView: View {
    @State private var model: RegisterViewModel
    @State private var focus: Field?

    private enum Field { case fullName, businessName, email, password }

    init(auth: AuthServiceProtocol, session: SessionStore) {
        _model = State(initialValue: RegisterViewModel(auth: auth, session: session))
    }

    var body: some View {
        AuthScaffold(title: "Crea tu cuenta", subtitle: "Son un par de datos y ya puedes armar tu tarjeta.") {
            VStack(alignment: .leading, spacing: 16) {
                if let banner = model.banner { FormBanner(text: banner) }
                SellioTextField(
                    label: "Tu nombre completo", text: $model.fullName, error: model.fieldErrors[.fullName], kind: .name,
                    submitLabel: .next, isFocused: binding(.fullName), onSubmit: { focus = .businessName }
                )
                SellioTextField(
                    label: "Nombre de tu negocio", text: $model.businessName, error: model.fieldErrors[.businessName],
                    kind: .name, contentType: .organizationName,
                    submitLabel: .next, isFocused: binding(.businessName), onSubmit: { focus = .email }
                )
                SellioTextField(
                    label: "Email", text: $model.email, error: model.fieldErrors[.email], kind: .email,
                    contentType: .emailAddress, submitLabel: .next, isFocused: binding(.email), onSubmit: { focus = .password }
                )
                VStack(alignment: .leading, spacing: 10) {
                    SellioTextField(
                        label: "Contraseña", text: $model.password, error: model.fieldErrors[.password], kind: .password,
                        contentType: .newPassword, submitLabel: .go, isFocused: binding(.password), onSubmit: submit
                    )
                    passwordRequirements
                }
                PrimaryButton(title: "Crear cuenta", isLoading: model.isLoading, action: submit)
                legal
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: model.fullName) { model.clearError(.fullName) }
        .onChange(of: model.businessName) { model.clearError(.businessName) }
        .onChange(of: model.email) { model.clearError(.email) }
        .onChange(of: model.password) { model.clearError(.password) }
    }

    private var passwordRequirements: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(RegisterValidator.passwordRequirements(for: model.password), id: \.text) { item in
                HStack(spacing: 8) {
                    Image(systemName: item.met ? "checkmark.circle.fill" : "circle")
                        .foregroundStyle(item.met ? Theme.success : Theme.muted)
                    Text(item.text)
                        .font(Theme.body(.footnote))
                        .foregroundStyle(item.met ? Theme.fg : Theme.muted)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("\(item.text): \(item.met ? "cumple" : "falta")")
            }
        }
    }

    private var legal: some View {
        Text("Al crear tu cuenta aceptas los [Términos](\(Links.terms.absoluteString)) y la [Política de privacidad](\(Links.privacy.absoluteString)).")
            .font(Theme.body(.footnote))
            .foregroundStyle(Theme.muted)
            .tint(Theme.coral)
            .fixedSize(horizontal: false, vertical: true)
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
        RegisterView(auth: PreviewAuth(), session: PreviewSession.make())
    }
    .preferredColorScheme(.dark)
}
#endif

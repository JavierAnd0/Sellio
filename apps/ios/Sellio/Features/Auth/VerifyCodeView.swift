import Observation
import SwiftUI

@MainActor
@Observable
final class VerifyCodeViewModel {
    static let codeLength = 6
    static let resendCooldown = 60

    let email: String
    var code = ""
    private(set) var isLoading = false
    private(set) var banner: String?
    private(set) var info: String?
    /// Arranca en 60: el código acaba de salir (registro) o de reenviarse (login sin confirmar).
    private(set) var secondsLeft = VerifyCodeViewModel.resendCooldown
    private(set) var isResending = false

    @ObservationIgnored private let auth: AuthServiceProtocol
    @ObservationIgnored private let session: SessionStore

    /// - Parameter codeSent: `false` si el código no pudo salir; entonces se puede reenviar ya y se avisa.
    init(email: String, auth: AuthServiceProtocol, session: SessionStore, codeSent: Bool = true) {
        self.email = email
        self.auth = auth
        self.session = session
        if !codeSent {
            secondsLeft = 0
            banner = "No pudimos enviarte el código. Toca “Reenviar código” para recibirlo."
        }
    }

    var isComplete: Bool { code.count == Self.codeLength }
    var canResend: Bool { secondsLeft == 0 }

    /// Deja solo dígitos (iOS puede pegar "123 456") y recorta a 6.
    func normalizeCode() {
        let digits = String(code.filter(\.isASCII).filter(\.isNumber).prefix(Self.codeLength))
        if digits != code { code = digits }
    }

    /// Una vez por segundo, desde la vista.
    func tick() {
        if secondsLeft > 0 { secondsLeft -= 1 }
    }

    func submit() async {
        guard isComplete, !isLoading else { return }
        isLoading = true
        banner = nil
        info = nil
        defer { isLoading = false }
        do {
            try await auth.verify(email: email, code: code)
            await session.bootstrap()
        } catch {
            banner = AuthErrorMessage.message(for: error)
        }
    }

    func resend() async {
        // `isResending` evita que dos toques seguidos manden dos correos.
        guard canResend, !isResending else { return }
        isResending = true
        banner = nil
        defer { isResending = false }
        do {
            try await auth.resendSignupCode(email: email)
            secondsLeft = Self.resendCooldown
            info = "Te enviamos un código nuevo."
        } catch {
            banner = AuthErrorMessage.message(for: error)
        }
    }

    /// Volver al inicio (por si el correo estaba mal escrito).
    func useAnotherEmail() async {
        await session.signOut(notice: nil)
    }
}

struct VerifyCodeView: View {
    @State private var model: VerifyCodeViewModel
    @FocusState private var codeFocused: Bool

    init(email: String, auth: AuthServiceProtocol, session: SessionStore) {
        _model = State(initialValue: VerifyCodeViewModel(email: email, auth: auth, session: session, codeSent: session.verificationCodeSent))
    }

    var body: some View {
        NavigationStack {
            AuthScaffold(
                title: "Revisa tu correo",
                subtitle: "Te enviamos un código de 6 dígitos a \(model.email). Escríbelo aquí para activar tu cuenta."
            ) {
                VStack(alignment: .leading, spacing: 16) {
                    if let banner = model.banner { FormBanner(text: banner) }
                    if let info = model.info { FormBanner(text: info, style: .info) }
                    codeField
                    PrimaryButton(title: "Verificar", isLoading: model.isLoading) { submit() }
                        .opacity(model.isComplete ? 1 : 0.5)
                        .disabled(!model.isComplete)
                    resendButton
                    TextLinkButton(title: "Usar otro correo", color: Theme.muted) {
                        Task { await model.useAnotherEmail() }
                    }
                }
            }
        }
        .tint(Theme.coral)
        .task {
            // Cuenta regresiva del reenvío; se cancela sola al salir de la pantalla.
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                model.tick()
            }
        }
        .onAppear { codeFocused = true }
    }

    private var codeField: some View {
        TextField("", text: $model.code, prompt: Text("······").foregroundStyle(Theme.muted.opacity(0.6)))
            .font(Theme.display(32))
            .tracking(8)
            .multilineTextAlignment(.center)
            .foregroundStyle(Theme.fg)
            .keyboardType(.numberPad)
            .textContentType(.oneTimeCode)
            .focused($codeFocused)
            .frame(minHeight: 64)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.input)
                    .strokeBorder(codeFocused ? Theme.coral : Theme.surfaceRaised, lineWidth: 1)
            )
            .accessibilityLabel("Código de 6 dígitos")
            .onChange(of: model.code) {
                model.normalizeCode()
                if model.isComplete { submit() }
            }
    }

    private var resendButton: some View {
        TextLinkButton(
            title: model.canResend ? "Reenviar código" : "Reenviar código en \(model.secondsLeft) s",
            color: model.canResend ? Theme.coral : Theme.muted
        ) {
            Task { await model.resend() }
        }
        .accessibilityHint(model.canResend ? "" : "Disponible cuando termine la cuenta regresiva")
    }

    private func submit() { Task { await model.submit() } }
}

#if DEBUG
#Preview {
    VerifyCodeView(email: "ana@cafeaurora.co", auth: PreviewAuth(), session: PreviewSession.make())
        .preferredColorScheme(.dark)
}
#endif

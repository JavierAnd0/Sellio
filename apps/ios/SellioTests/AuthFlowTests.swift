import Auth
import Foundation
import Testing
@testable import Sellio

@MainActor
final class ScriptedAuth: AuthServiceProtocol {
    var storedSession = false
    var signInError: Error?
    var signUpError: Error?
    var verifyError: Error?
    var resendError: Error?
    var resetError: Error?
    private(set) var signUps: [RegisterInput] = []
    private(set) var verifies: [(email: String, code: String)] = []
    private(set) var resends: [String] = []
    private(set) var resets: [String] = []

    func hasStoredSession() async -> Bool { storedSession }
    func signIn(email: String, password: String) async throws {
        if let signInError { throw signInError }
        storedSession = true
    }
    func signUp(_ input: RegisterInput) async throws {
        signUps.append(input)
        if let signUpError { throw signUpError }
    }
    func verify(email: String, code: String) async throws {
        verifies.append((email, code))
        if let verifyError { throw verifyError }
        storedSession = true
    }
    func resendSignupCode(email: String) async throws {
        resends.append(email)
        if let resendError { throw resendError }
    }
    func sendPasswordReset(email: String) async throws {
        resets.append(email)
        if let resetError { throw resetError }
    }
    func accessToken() async throws -> String { "token" }
    func signOut() async { storedSession = false }
}

func authAPIError(_ code: ErrorCode, status: Int = 400) -> AuthError {
    let response = HTTPURLResponse(url: URL(string: "http://localhost")!, statusCode: status, httpVersion: nil, headerFields: nil)!
    return .api(message: "x", errorCode: code, underlyingData: Data(), underlyingResponse: response)
}

@MainActor
@Suite struct AuthFlowTests {
    func makeSession(_ auth: ScriptedAuth, me: Me = .stub()) -> SessionStore {
        SessionStore(auth: auth, api: FakeAPI(.success(me)))
    }

    // MARK: Registro

    @Test func registerSuccessGoesToVerify() async {
        let auth = ScriptedAuth()
        let session = makeSession(auth)
        let model = RegisterViewModel(auth: auth, session: session)
        model.fullName = "Ana Pérez"; model.businessName = "Café Aurora"
        model.email = " a@b.co "; model.password = "Abcdefg1"
        await model.submit()
        #expect(session.state == .needsVerification(email: "a@b.co"))
        #expect(auth.signUps.first?.email == "a@b.co")
        #expect(auth.signUps.first?.businessName == "Café Aurora")
    }

    @Test func registerInvalidInputShowsFieldErrorsAndSendsNothing() async {
        let auth = ScriptedAuth()
        let session = makeSession(auth)
        let model = RegisterViewModel(auth: auth, session: session)
        model.password = "abc"
        await model.submit()
        #expect(model.fieldErrors[.password] == "Mínimo 8 caracteres")
        #expect(model.fieldErrors[.email] == "Ingresa un email válido")
        #expect(auth.signUps.isEmpty)
        #expect(session.state == .loading)
    }

    @Test func registerServerFieldErrorShowsUnderThatField() async {
        let auth = ScriptedAuth()
        auth.signUpError = APIError(code: "invalid_input", message: "Este email ya está registrado", field: "email")
        let model = RegisterViewModel(auth: auth, session: makeSession(auth))
        model.fullName = "Ana Pérez"; model.businessName = "Café"; model.email = "a@b.co"; model.password = "Abcdefg1"
        await model.submit()
        #expect(model.fieldErrors[.email] == "Este email ya está registrado")
        #expect(model.banner == nil)
        #expect(!model.isLoading)
    }

    @Test func editingAFieldClearsItsError() async {
        let auth = ScriptedAuth()
        let model = RegisterViewModel(auth: auth, session: makeSession(auth))
        model.password = "abc"
        await model.submit()
        #expect(model.fieldErrors[.password] != nil)
        model.clearError(.password)
        #expect(model.fieldErrors[.password] == nil)
        #expect(model.fieldErrors[.email] != nil) // los demás siguen
    }

    @Test func registerServerErrorWithoutFieldShowsBanner() async {
        let auth = ScriptedAuth()
        auth.signUpError = APIError.server
        let model = RegisterViewModel(auth: auth, session: makeSession(auth))
        model.fullName = "Ana Pérez"; model.businessName = "Café"; model.email = "a@b.co"; model.password = "Abcdefg1"
        await model.submit()
        #expect(model.banner == APIError.server.message)
        #expect(model.fieldErrors.isEmpty)
    }

    // MARK: Login

    @Test func loginSuccessLoadsMe() async {
        let auth = ScriptedAuth()
        let me = Me.stub()
        let session = makeSession(auth, me: me)
        let model = LoginViewModel(auth: auth, session: session)
        model.email = "a@b.co"; model.password = "Abcdefg1"
        await model.submit()
        #expect(session.state == .signedIn(me))
    }

    @Test func unconfirmedLoginGoesToVerify() async {
        let auth = ScriptedAuth()
        auth.signInError = authAPIError(.emailNotConfirmed)
        let session = makeSession(auth)
        let model = LoginViewModel(auth: auth, session: session)
        model.email = "a@b.co"; model.password = "Abcdefg1"
        await model.submit()
        #expect(session.state == .needsVerification(email: "a@b.co"))
        #expect(auth.resends == ["a@b.co"]) // llega un código nuevo
        #expect(model.banner == nil)
    }

    @Test func wrongCredentialsShowsSpanishBanner() async {
        let auth = ScriptedAuth()
        auth.signInError = authAPIError(.invalidCredentials)
        let session = makeSession(auth)
        let model = LoginViewModel(auth: auth, session: session)
        model.email = "a@b.co"; model.password = "x"
        await model.submit()
        #expect(model.banner == "Email o contraseña incorrectos.")
        #expect(session.state == .loading)
    }

    @Test func loginWithEmptyFieldsDoesNotCallServer() async {
        let auth = ScriptedAuth()
        auth.signInError = authAPIError(.invalidCredentials)
        let model = LoginViewModel(auth: auth, session: makeSession(auth))
        await model.submit()
        #expect(model.banner == "Escribe tu email y tu contraseña.")
    }

    // MARK: Verificación

    @Test func verifySuccessBootstrapsIntoApp() async {
        let auth = ScriptedAuth()
        let me = Me.stub()
        let session = makeSession(auth, me: me)
        session.requireVerification(email: "a@b.co")
        let model = VerifyCodeViewModel(email: "a@b.co", auth: auth, session: session)
        model.code = "123456"
        await model.submit()
        #expect(auth.verifies.first?.code == "123456")
        #expect(session.state == .signedIn(me))
    }

    @Test func verifyWrongCodeShowsMessage() async {
        let auth = ScriptedAuth()
        auth.verifyError = authAPIError(.otpExpired)
        let session = makeSession(auth)
        session.requireVerification(email: "a@b.co")
        let model = VerifyCodeViewModel(email: "a@b.co", auth: auth, session: session)
        model.code = "000000"
        await model.submit()
        #expect(model.banner == "El código no es correcto o ya venció. Pide uno nuevo.")
        #expect(session.state == .needsVerification(email: "a@b.co"))
    }

    @Test func codeKeepsOnlySixDigits() {
        let model = VerifyCodeViewModel(email: "a@b.co", auth: ScriptedAuth(), session: makeSession(ScriptedAuth()))
        model.code = "12 34-56789"
        model.normalizeCode()
        #expect(model.code == "123456")
        #expect(model.isComplete)
    }

    @Test func resendHasSixtySecondCooldown() async {
        let auth = ScriptedAuth()
        let model = VerifyCodeViewModel(email: "a@b.co", auth: auth, session: makeSession(auth))
        #expect(model.secondsLeft == 60) // el código acaba de salir
        #expect(!model.canResend)
        for _ in 0..<60 { model.tick() }
        #expect(model.canResend)
        await model.resend()
        #expect(auth.resends == ["a@b.co"])
        #expect(model.secondsLeft == 60)
        #expect(!model.canResend)
        #expect(model.info == "Te enviamos un código nuevo.")
    }

    // MARK: Recuperar contraseña

    @Test func forgotPasswordSendsAndConfirms() async {
        let auth = ScriptedAuth()
        let model = ForgotPasswordViewModel(auth: auth)
        model.email = "a@b.co"
        await model.submit()
        #expect(auth.resets == ["a@b.co"])
        #expect(model.sent)
    }

    @Test func forgotPasswordRejectsBadEmail() async {
        let auth = ScriptedAuth()
        let model = ForgotPasswordViewModel(auth: auth)
        model.email = "nope"
        await model.submit()
        #expect(auth.resets.isEmpty)
        #expect(model.emailError == "Ingresa un email válido")
    }

    // MARK: Mensajes

    @Test func errorMessages() {
        #expect(AuthErrorMessage.isEmailNotConfirmed(authAPIError(.emailNotConfirmed)))
        #expect(!AuthErrorMessage.isEmailNotConfirmed(authAPIError(.invalidCredentials)))
        #expect(AuthErrorMessage.message(for: URLError(.notConnectedToInternet)) == APIError.network.message)
        #expect(AuthErrorMessage.message(for: authAPIError(.overEmailSendRateLimit, status: 429))
            == "Hiciste muchos intentos. Espera un momento e intenta de nuevo.")
    }
}

import Auth
import Foundation

/// Traduce errores de autenticación (supabase-swift o API) a mensajes en español para mostrar.
enum AuthErrorMessage {
    static let generic = "Algo salió mal. Intenta de nuevo."

    /// El correo existe pero falta confirmarlo (se detecta por el código del error, no por el texto).
    static func isEmailNotConfirmed(_ error: Error) -> Bool {
        (error as? AuthError)?.errorCode == .emailNotConfirmed
    }

    static func message(for error: Error) -> String {
        if let api = error as? APIError { return api.message }
        if error is URLError { return APIError.network.message }
        guard let auth = error as? AuthError else { return generic }
        switch auth.errorCode {
        case .invalidCredentials: return "Email o contraseña incorrectos."
        case .otpExpired: return "El código no es correcto o ya venció. Pide uno nuevo."
        case .overRequestRateLimit, .overEmailSendRateLimit:
            return "Hiciste muchos intentos. Espera un momento e intenta de nuevo."
        default: return generic
        }
    }
}

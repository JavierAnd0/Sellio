import Foundation

/// Mismas reglas y mensajes que `registerAccount` en el servidor, para avisar antes de enviar.
enum RegisterValidator {
    /// Los valores coinciden con el `field` que devuelve `POST /register`.
    enum Field: String, Hashable, Sendable {
        case fullName, businessName, email, password
    }

    static let minPasswordLength = 8

    static func validate(_ input: RegisterInput) -> [Field: String] {
        var errors: [Field: String] = [:]
        if !isValidEmail(input.email) { errors[.email] = "Ingresa un email válido" }
        if let message = passwordError(input.password) { errors[.password] = message }
        if input.fullName.trimmingCharacters(in: .whitespacesAndNewlines).count < 2 {
            errors[.fullName] = "Ingresa tu nombre completo"
        }
        if (input.businessName ?? "").trimmingCharacters(in: .whitespacesAndNewlines).count < 2 {
            errors[.businessName] = "Ingresa el nombre de tu negocio"
        }
        return errors
    }

    static func isValidEmail(_ email: String) -> Bool {
        email.trimmingCharacters(in: .whitespaces)
            .range(of: #"^[^\s@]+@[^\s@]+\.[^\s@]+$"#, options: .regularExpression) != nil
    }

    static func passwordError(_ password: String) -> String? {
        if password.count < minPasswordLength { return "Mínimo 8 caracteres" }
        if !hasUppercase(password) { return "Debe tener al menos una mayúscula" }
        if !hasNumber(password) { return "Debe tener al menos un número" }
        return nil
    }

    /// Lista que se muestra mientras la persona escribe la contraseña.
    static func passwordRequirements(for password: String) -> [(text: String, met: Bool)] {
        [
            ("Mínimo 8 caracteres", password.count >= minPasswordLength),
            ("Una mayúscula", hasUppercase(password)),
            ("Un número", hasNumber(password)),
        ]
    }

    private static func hasUppercase(_ s: String) -> Bool { s.contains { $0.isUppercase } }
    private static func hasNumber(_ s: String) -> Bool { s.contains { $0.isNumber } }
}

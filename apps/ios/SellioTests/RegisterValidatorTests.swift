import Testing
@testable import Sellio

extension RegisterInput {
    static func stub(
        email: String = "ana@cafe.co",
        password: String = "Abcdefg1",
        fullName: String = "Ana Pérez",
        businessName: String? = "Café Aurora"
    ) -> RegisterInput {
        RegisterInput(email: email, password: password, fullName: fullName, businessName: businessName)
    }
}

@Suite struct RegisterValidatorTests {
    @Test func validInputHasNoErrors() {
        #expect(RegisterValidator.validate(.stub()).isEmpty)
    }

    @Test func passwordWithoutUppercase() {
        #expect(RegisterValidator.validate(.stub(password: "abcdefg1"))[.password] == "Debe tener al menos una mayúscula")
    }

    @Test func passwordWithoutNumber() {
        #expect(RegisterValidator.validate(.stub(password: "Abcdefgh"))[.password] == "Debe tener al menos un número")
    }

    @Test func shortPassword() {
        #expect(RegisterValidator.validate(.stub(password: "Ab1"))[.password] == "Mínimo 8 caracteres")
    }

    @Test func invalidEmail() {
        #expect(RegisterValidator.validate(.stub(email: "ana@"))[.email] == "Ingresa un email válido")
        #expect(RegisterValidator.validate(.stub(email: "sin arroba"))[.email] == "Ingresa un email válido")
    }

    @Test func emptyNamesAreRejected() {
        let errors = RegisterValidator.validate(.stub(fullName: "  ", businessName: ""))
        #expect(errors[.fullName] == "Ingresa tu nombre completo")
        #expect(errors[.businessName] == "Ingresa el nombre de tu negocio")
        #expect(RegisterValidator.validate(.stub(businessName: nil))[.businessName] == "Ingresa el nombre de tu negocio")
    }

    @Test func requirementsReflectPassword() {
        let met = RegisterValidator.passwordRequirements(for: "Abcdefg1").map(\.met)
        #expect(met == [true, true, true])
        #expect(RegisterValidator.passwordRequirements(for: "abc").map(\.met) == [false, false, false])
    }
}

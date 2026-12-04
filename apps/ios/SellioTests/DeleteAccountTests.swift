import Foundation
import Testing
@testable import Sellio

@MainActor
@Suite struct DeleteAccountTests {
    @Test func deleteRequiresExactBusinessName() async throws {
        let api = ScriptedAPI()
        api.set("/account", data: Data("{}".utf8))
        var deleted = 0
        let model = DeleteAccountModel(businessName: "Café Aurora", api: api, onDeleted: { deleted += 1 })

        model.typedName = "café aurora"
        #expect(!model.canDelete)
        await model.delete()
        #expect(api.callCount("/account") == 0)

        model.typedName = "  Café Aurora \n"
        #expect(model.canDelete)
        await model.delete()
        #expect(api.callCount("/account") == 1)
        let body = try #require(api.lastBody("/account"))
        #expect(try JSONSerialization.jsonObject(with: body) as? [String: String] == ["confirmName": "  Café Aurora \n"])
        #expect(deleted == 1)
    }

    @Test func deleteFailureShowsServerMessage() async {
        let api = ScriptedAPI()
        api.set("/account", error: APIError(code: "invalid_input", message: "Escribe el nombre de tu negocio tal cual para confirmar."))
        var deleted = 0
        let model = DeleteAccountModel(businessName: "Café Aurora", api: api, onDeleted: { deleted += 1 })
        model.typedName = "Café Aurora"
        await model.delete()
        #expect(deleted == 0)
        #expect(model.errorMessage == "Escribe el nombre de tu negocio tal cual para confirmar.")
    }
}

import Foundation
import Testing
@testable import Sellio

@MainActor
@Suite struct CardsViewModelTests {
    private func cardJSON(_ card: Card) throws -> Data { try JSONEncoder.sellio.encode(card) }

    @Test func loadsCardsAndCatalog() async throws {
        let api = ScriptedAPI()
        api.set("/cards", data: try fixture("cards"))
        api.set("/catalog", data: try fixture("catalog"))
        let model = CardsViewModel(api: api)
        await model.load()
        guard case .loaded(let cards) = model.phase else { Issue.record("no cargó: \(model.phase)"); return }
        #expect(!cards.isEmpty)
        #expect(model.catalog != nil)
    }

    @Test func loadFailureShowsMessage() async {
        let api = ScriptedAPI()
        api.set("/cards", error: APIError.server)
        let model = CardsViewModel(api: api)
        await model.load()
        #expect(model.phase == .failed(APIError.server.message))
    }

    @Test func planLimitErrorOffersPlans() async {
        let api = ScriptedAPI()
        let message = "Has alcanzado el límite de 1 tarjeta en el plan Gratuito. Mejora tu plan en la pestaña Plan."
        api.set("/cards", error: APIError(code: "plan_limit", message: message))
        let model = CardsViewModel(api: api)
        let result = await model.save(draft: BuilderDraft(card: nil).filledForTest(), editing: nil)
        guard case .failure = result else { Issue.record("debió fallar"); return }
        #expect(model.alert?.showsPlansButton == true)
        #expect(model.alert?.message == message)
    }

    @Test func trialExpiredOffersPlans() async {
        let api = ScriptedAPI()
        api.set("/cards", error: APIError(code: "trial_expired", message: "Tu prueba gratuita ha expirado."))
        let model = CardsViewModel(api: api)
        _ = await model.save(draft: BuilderDraft(card: nil).filledForTest(), editing: nil)
        #expect(model.alert?.showsPlansButton == true)
    }

    @Test func lockedOptionOffersPlans() async {
        let api = ScriptedAPI()
        api.set("/cards/card-1", error: APIError(code: "locked_option", message: "«Luxury» es del plan Elite.", field: "design"))
        let model = CardsViewModel(api: api)
        let card = Card.stub()
        _ = await model.save(draft: BuilderDraft(card: card), editing: card)
        #expect(model.alert?.showsPlansButton == true)
        #expect(model.alert?.message == "«Luxury» es del plan Elite.")
    }

    @Test func fieldErrorIsReturnedWithoutAlert() async {
        let api = ScriptedAPI()
        let error = APIError(code: "invalid_input", message: "No puedes cambiar el número de sellos mientras la tarjeta tenga usuarios activos.", field: "pointsForReward")
        api.set("/cards/card-1", error: error)
        let model = CardsViewModel(api: api)
        let card = Card.stub()
        let result = await model.save(draft: BuilderDraft(card: card), editing: card)
        #expect(result == .failure(error))
        #expect(model.alert == nil)
    }

    @Test func otherErrorShowsAlertWithoutPlans() async {
        let api = ScriptedAPI()
        api.set("/cards", error: APIError.network)
        let model = CardsViewModel(api: api)
        _ = await model.save(draft: BuilderDraft(card: nil).filledForTest(), editing: nil)
        #expect(model.alert?.showsPlansButton == false)
        #expect(model.alert?.message == APIError.network.message)
    }

    @Test func saveUpdatesListAndSendsOnlyAppKeys() async throws {
        let api = ScriptedAPI()
        let card = Card.stub(design: ["freeLayout": true, "freeElems": [["id": "a"]]])
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [card]]))
        api.set("/cards/card-1", data: try cardJSON(Card.stub(name: "Nuevo nombre")))
        let model = CardsViewModel(api: api)
        await model.load()
        var draft = BuilderDraft(card: card)
        draft.name = "Nuevo nombre"
        let result = await model.save(draft: draft, editing: card)
        guard case .success(let saved) = result else { Issue.record("no guardó"); return }
        #expect(saved.name == "Nuevo nombre")
        guard case .loaded(let cards) = model.phase else { Issue.record("sin lista"); return }
        #expect(cards.first?.name == "Nuevo nombre")

        let body = try #require(api.lastBody("/cards/card-1"))
        let json = try JSONDecoder().decode(JSONValue.self, from: body)
        #expect(json["design"]?["freeElems"] == nil)
        #expect(json["design"]?["freeLayout"] == nil)
        #expect(json["name"] == "Nuevo nombre")
    }

    @Test func invalidDraftIsNotSent() async {
        let api = ScriptedAPI()
        let model = CardsViewModel(api: api)
        let result = await model.save(draft: BuilderDraft(card: nil), editing: nil)
        guard case .failure(let error) = result else { Issue.record("debió fallar"); return }
        #expect(error.code == "invalid_input")
        #expect(error.field == "name")
        #expect(api.callCount("/cards") == 0)
    }

    @Test func concurrentSavesSendOnce() async throws {
        let api = ScriptedAPI()
        api.set("/cards", data: try cardJSON(Card.stub()))
        api.delay = .milliseconds(100)
        let model = CardsViewModel(api: api)
        let draft = BuilderDraft(card: nil).filledForTest()
        async let a = model.save(draft: draft, editing: nil)
        async let b = model.save(draft: draft, editing: nil)
        _ = await (a, b)
        #expect(api.callCount("/cards") == 1)
    }
}

extension BuilderDraft {
    func filledForTest() -> BuilderDraft {
        var d = self
        d.name = "Tarjeta"
        d.rewardDescription = "Un café"
        return d
    }
}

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

    @Test func lockedOptionUsesPlanTitleFromCatalog() async throws {
        let api = ScriptedAPI()
        api.set("/catalog", data: try fixture("catalog"))
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [Card]()]))
        api.set("/cards/card-1", error: APIError(code: "locked_option", message: "«Glass» es del plan Elite.", field: "design"))
        let model = CardsViewModel(api: api)
        await model.load()
        let card = Card.stub()
        var draft = BuilderDraft(card: card)
        draft.template = "glass"
        _ = await model.save(draft: draft, editing: card)
        #expect(model.alert?.title == "Disponible en el plan Elite")
        #expect(model.alert?.message == "«Glass» es del plan Elite.")
        #expect(model.alert?.showsPlansButton == true)
    }

    @Test func lockedOptionWithoutCatalogUsesNeutralTitle() async {
        let api = ScriptedAPI()
        api.set("/cards/card-1", error: APIError(code: "locked_option", message: "«Glass» es del plan Elite.", field: "design"))
        let model = CardsViewModel(api: api)
        let card = Card.stub()
        _ = await model.save(draft: BuilderDraft(card: card), editing: card)
        #expect(model.alert?.title == "Opción no disponible en tu plan")
        #expect(model.alert?.showsPlansButton == true)
    }

    @Test func createdCardIsAppendedToList() async throws {
        let api = ScriptedAPI()
        let existing = Card.stub(id: "card-1", name: "Primera")
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [existing]]))
        let model = CardsViewModel(api: api)
        await model.load()
        api.set("/cards", data: try cardJSON(Card.stub(id: "card-2", name: "Segunda")))
        let result = await model.save(draft: BuilderDraft(card: nil).filledForTest(), editing: nil)
        guard case .success = result else { Issue.record("no creó"); return }
        guard case .loaded(let cards) = model.phase else { Issue.record("sin lista"); return }
        #expect(cards.map(\.id) == ["card-1", "card-2"])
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
        // El modo libre se reenvía tal cual (posiciones intactas) y la letra ya no viaja.
        #expect(json["design"]?["freeElems"] == [["id": "a"]])
        #expect(json["design"]?["freeLayout"] == true)
        #expect(json["design"]?["font"] == nil)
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

@MainActor
@Suite struct CardDeleteAndLimitTests {
    @Test func deleteRemovesCardFromList() async throws {
        let api = ScriptedAPI()
        let a = Card.stub(id: "card-1"), b = Card.stub(id: "card-2")
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [a, b]]))
        api.set("DELETE /cards/card-1", data: Data(#"{"result":"deleted"}"#.utf8))
        var meRefreshes = 0
        let cards = CardsViewModel(api: api, refreshMe: { meRefreshes += 1 })
        await cards.load()
        // Lo que devuelve el servidor al volver a pedir la lista.
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [b]]))
        let model = DeleteCardModel(card: a, cards: cards)
        #expect(!model.canDelete)
        model.typed = "  Eliminar Tarjeta "
        #expect(model.isConfirmed)
        await model.delete()
        #expect(model.phase == .deleted)
        #expect(api.callCount("DELETE /cards/card-1") == 1)
        guard case .loaded(let list) = cards.phase else { Issue.record("sin lista"); return }
        #expect(list.map(\.id) == ["card-2"])
        #expect(api.callCount("/cards") == 2)
        #expect(meRefreshes == 1)
        #expect(cards.alert == nil)
    }

    @Test func deactivatedCardStaysInactiveCountsForTheLimitAndExplainsWhy() async throws {
        let api = ScriptedAPI()
        let a = Card.stub(id: "card-1")
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [a]]))
        api.set("DELETE /cards/card-1", data: Data(#"{"result":"deactivated"}"#.utf8))
        var meRefreshes = 0
        let cards = CardsViewModel(api: api, refreshMe: { meRefreshes += 1 })
        await cards.load()
        var inactive = a
        inactive.active = false
        api.set("/cards", data: try JSONEncoder.sellio.encode(["cards": [inactive]]))
        let model = DeleteCardModel(card: a, cards: cards)
        model.typed = DeleteCardModel.confirmPhrase
        await model.delete()
        #expect(model.phase == .deleted)
        guard case .loaded(let list) = cards.phase else { Issue.record("sin lista"); return }
        #expect(list.map(\.id) == ["card-1"])
        #expect(list.first?.active == false)
        #expect(CardsViewModel.limitState(cardCount: list.count, limit: 1) == .reached(limit: 1))
        #expect(cards.alert == CardsViewModel.deactivatedAlert)
        #expect(cards.alert?.message.contains("se desactiva para conservar su historial") == true)
        #expect(meRefreshes == 1)
    }

    @Test func cancelledDeleteDoesNotLeaveTheSheetStuck() async {
        let api = ScriptedAPI()
        api.set("DELETE /cards/card-1", error: CancellationError())
        let cards = CardsViewModel(api: api)
        let model = DeleteCardModel(card: .stub(), cards: cards)
        model.typed = DeleteCardModel.confirmPhrase
        await model.delete()
        #expect(model.phase == .idle)
        #expect(model.canDelete)
        #expect(!cards.isDeleting)
    }

    @Test func deleteNeedsTheExactPhrase() async {
        let api = ScriptedAPI()
        let model = DeleteCardModel(card: .stub(), cards: CardsViewModel(api: api))
        model.typed = "eliminar"
        await model.delete()
        #expect(model.phase == .idle)
        #expect(api.callCount("DELETE /cards/card-1") == 0)
    }

    @Test func deleteFailureShowsServerMessage() async throws {
        let api = ScriptedAPI()
        api.set("DELETE /cards/card-1", error: APIError(code: "forbidden", message: "No tienes permiso."))
        let model = DeleteCardModel(card: .stub(), cards: CardsViewModel(api: api))
        model.typed = DeleteCardModel.confirmPhrase
        await model.delete()
        #expect(model.phase == .failed("No tienes permiso."))
    }

    @Test func consequencesUseMemberCount() {
        let model = DeleteCardModel(card: .stub(), cards: CardsViewModel(api: ScriptedAPI()))
        #expect(model.consequences.first == "3 clientes no podrán acumular puntos ni canjear recompensas")
    }

    @Test func limitStateFollowsPlanLimit() {
        #expect(CardsViewModel.limitState(cardCount: 1, limit: 1) == .reached(limit: 1))
        #expect(CardsViewModel.limitState(cardCount: 0, limit: 1) == .available)
        #expect(CardsViewModel.limitState(cardCount: 40, limit: nil) == .available)
        #expect(CardsViewModel.limitMessage(1) == "Llegaste al límite de 1 tarjeta de tu plan. Mejora tu plan para crear más.")
    }

    @Test func uploadStampReturnsURLAndSendsMultipart() async throws {
        let api = ScriptedAPI()
        api.set("/cards/stamp-image", data: try fixture("stamp-image"))
        let model = CardsViewModel(api: api)
        let result = await model.uploadStampImage(Data([0x89, 0x50, 0x4E, 0x47]))
        guard case .success(let url) = result else { Issue.record("no subió"); return }
        #expect(url.hasSuffix(".png"))
        let body = String(decoding: try #require(api.lastBody("/cards/stamp-image")), as: UTF8.self)
        #expect(body.contains(#"name="image""#))
        #expect(body.contains("Content-Type: image/png"))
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

@MainActor
@Suite struct CardSnapshotterKeyTests {
    @Test func cacheKeyIgnoresRenderIdButFollowsTheServer() {
        let dev = URL(string: "http://192.168.1.10:3300/embed/card-preview")!
        let prod = URL(string: "https://app.sellio.co/embed/card-preview")!
        var payload = PreviewPayload(design: ["template": .string("classic")], primaryColor: "#E8341A", side: .front)
        let key = CardSnapshotter.cacheKey(for: payload, pageURL: dev)
        payload.renderId = "otro"
        #expect(CardSnapshotter.cacheKey(for: payload, pageURL: dev) == key)
        #expect(CardSnapshotter.cacheKey(for: payload, pageURL: prod) != key)
    }
}

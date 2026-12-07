import Foundation
import Testing
@testable import Sellio

extension Card {
    static func stub(
        id: String = "card-1",
        name: String = "Tarjeta de cafés",
        pointsForReward: Int = 10,
        design: [String: JSONValue] = [:]
    ) -> Card {
        Card(
            id: id, name: name, description: "Cada café suma un sello.", pointsPerCheckin: 1,
            pointsForReward: pointsForReward, rewardDescription: "Un café gratis", maxMembers: nil, active: true,
            design: .object(design), activeMembers: 3, publicUrl: URL(string: "https://cards.sellio.co/check-in/cafe")!
        )
    }
}

extension BuilderDraft {
    static func stub() -> BuilderDraft { BuilderDraft(card: .stub()) }
}

extension JSONValue {
    var arrayFirst: JSONValue? {
        if case .array(let items) = self { return items.first }
        return nil
    }
}

@Suite struct BuilderDraftTests {
    private var catalog: Catalog { get throws { try JSONDecoder.sellio.decode(Catalog.self, from: fixture("catalog")) } }

    @Test func designPatchOnlyContainsAppKeys() throws {
        let d = BuilderDraft(card: .stub(design: [
            "template": "classic", "font": "cinzel", "customFontUrl": "https://fonts.example/x.css", "primaryColor": "#123456",
        ]))
        let patch = d.designPatch(catalog: try catalog)
        #expect(Set(patch.keys).isSubset(of: BuilderDraft.designKeys))
        #expect(patch["template"] == "classic")
        // La letra ya no se edita ni se manda (la web la quitó).
        #expect(patch["font"] == nil)
        #expect(!BuilderDraft.designKeys.contains("font"))
    }

    @Test func readsDesignFromCard() {
        let d = BuilderDraft(card: .stub(design: [
            "template": "luxury", "palette": "teal", "cardType": "points", "pattern": "dots", "qrStyle": "logo",
            "stampIcon": "coffee", "stampShape": "circle", "showBadge": true, "badgeText": "Miembro oro",
            "showMemberNum": true, "specialEffect": "foil", "gradientStyle": "radial", "customLayout": "split",
            "customElemQr": false, "businessName": "Café Aurora", "cardName": "Club", "pointsStyle": "bar",
            "freeLayout": true, "freeElems": [["id": "biz", "x": 10, "y": 20, "visible": true, "fontSize": 15, "color": "#fff", "fontWeight": 800]],
        ]))
        #expect(d.template == "luxury")
        #expect(d.cardType == .points)
        #expect(d.pattern == "dots")
        #expect(d.qrStyle == "logo")
        #expect(d.stampShape == "circle")
        #expect(d.badgeText == "Miembro oro")
        #expect(d.customLayout == "split")
        #expect(d.customElements["customElemQr"] == false)
        #expect(d.customElements["customElemBiz"] == true)
        #expect(d.pointsStyle == "bar")
        #expect(d.freeLayout)
        #expect(d.freeElems.first?.id == "biz")
        #expect(d.description == "Cada café suma un sello.")
    }

    @Test func newDraftUsesWebDefaults() {
        let d = BuilderDraft(card: nil)
        #expect(d.isNew)
        #expect(d.pointsPerCheckin == 1)
        #expect(d.pointsForReward == 10)
        #expect(d.maxMembers == nil)
        #expect(d.cardType == .stamps)
        #expect(d.template == "classic")
        #expect(d.stampIcon == "check")
        #expect(d.badgeText == "Cliente VIP")
        #expect(d.pattern == "none")
        #expect(d.qrStyle == "simple")
        #expect(!d.freeLayout)
    }

    /// Las tarjetas de sellos nuevas guardan `pointsStyle: 'stamps'`, como el asistente web.
    @Test func newStampsCardSavesStampsStyle() throws {
        let patch = BuilderDraft(card: nil).designPatch(catalog: try catalog)
        #expect(patch["pointsStyle"] == "stamps")
        var points = BuilderDraft(card: nil)
        points.setCardType(.points)
        #expect(points.designPatch(catalog: try catalog)["pointsStyle"] == "number")
        points.setCardType(.stamps)
        #expect(points.pointsStyle == "stamps")
    }

    @Test func stampsCardsSendOnePointPerVisit() throws {
        var d = BuilderDraft(card: nil).filledForTest()
        d.pointsPerCheckin = 7
        #expect(d.input(catalog: try catalog).pointsPerCheckin == 1)
        d.setCardType(.points)
        d.pointsPerCheckin = 7
        #expect(d.input(catalog: try catalog).pointsPerCheckin == 7)
    }

    @Test func stampCountMustBeBetweenTwoAndTwenty() {
        var d = BuilderDraft(card: nil).filledForTest()
        d.pointsForReward = 1
        #expect(d.validationErrors()[.pointsForReward] == "Entre 2 y 20 sellos")
        d.pointsForReward = 21
        #expect(d.validationErrors()[.pointsForReward] == "Entre 2 y 20 sellos")
        d.pointsForReward = 2
        #expect(d.validationErrors()[.pointsForReward] == nil)
        d.pointsForReward = 20
        #expect(d.validationErrors().isEmpty)
    }

    @Test func pointsRangesMatchWeb() {
        var d = BuilderDraft(card: nil).filledForTest()
        d.setCardType(.points)
        d.pointsPerCheckin = 0
        d.pointsForReward = 10_000
        #expect(d.validationErrors()[.pointsPerCheckin] == "Mínimo 1 punto por visita")
        #expect(d.validationErrors()[.pointsForReward] == "Máximo 9999 puntos")
        d.pointsPerCheckin = 9999
        d.pointsForReward = 9999
        #expect(d.validationErrors().isEmpty)
    }

    /// Al pasar a sellos, el premio queda dentro de 2–20 y cada visita suma 1.
    @Test func switchingToStampsClampsTheGoal() {
        var d = BuilderDraft(card: nil)
        d.setCardType(.points)
        d.pointsForReward = 500
        d.pointsPerCheckin = 50
        d.setCardType(.stamps)
        #expect(d.pointsForReward == 20)
        #expect(d.pointsPerCheckin == 1)
    }

    @Test func typeIsReadOnlyAfterCreation() throws {
        var d = BuilderDraft(card: .stub(design: ["cardType": "stamps"]))
        d.setCardType(.points)
        #expect(d.cardType == .stamps)
        #expect(d.designPatch(catalog: try catalog)["cardType"] == "stamps")
    }

    @Test func webLimitsForTexts() {
        var d = BuilderDraft(card: nil).filledForTest()
        d.name = String(repeating: "a", count: 26)
        d.businessName = String(repeating: "b", count: 31)
        d.description = String(repeating: "c", count: 201)
        let errors = d.validationErrors()
        #expect(errors[.name] == "Máximo 25 caracteres")
        #expect(errors[.businessName] == "Máximo 30 caracteres")
        #expect(errors[.description] == "Máximo 200 caracteres")
    }

    @Test func validationMessagesMatchServer() {
        var d = BuilderDraft(card: nil)
        d.name = "   "
        #expect(d.validationErrors()[.name] == "El nombre es obligatorio")
        #expect(d.validationErrors()[.rewardDescription] == "La descripción de la recompensa es obligatoria")
        #expect(BuilderDraft.stub().validationErrors().isEmpty)
    }

    @Test func emptyDescriptionIsSentAsNull() throws {
        var d = BuilderDraft(card: nil).filledForTest()
        d.description = "  "
        #expect(d.input(catalog: try catalog).description == nil)
        d.description = "Un sello por café"
        #expect(d.input(catalog: try catalog).description == "Un sello por café")
    }

    /// Lo que se omite sale del catálogo: opción con plan, igual a `defaults` y que la tarjeta no tenía guardada.
    @Test func gatedDefaultsAreOmittedFromCatalog() throws {
        let catalog = try catalog
        var d = BuilderDraft(card: nil)
        let patch = d.designPatch(catalog: catalog)
        #expect(patch["stampShape"] == nil)       // "square" es Basic y es el default
        #expect(patch["template"] == "classic")   // gratis: se manda
        #expect(patch["pattern"] == "none")       // gratis: se manda
        d.stampShape = "circle"
        #expect(d.designPatch(catalog: catalog)["stampShape"] == "circle")
        let stored = BuilderDraft(card: .stub(design: ["stampShape": "square"]))
        #expect(stored.designPatch(catalog: catalog)["stampShape"] == "square")
        // Sin catálogo no se sabe qué tiene plan: se manda todo.
        #expect(BuilderDraft(card: nil).designPatch(catalog: nil)["stampShape"] == "square")
    }

    @Test func gradientComboMatchesWeb() throws {
        var d = BuilderDraft(card: nil)
        d.setGradient(start: "#1a0806", end: "#e8341a")
        let patch = d.designPatch(catalog: try catalog)
        #expect(patch["customPrimary"] == "#E8341A")
        #expect(patch["customGradDark"] == "#1A0806")
        #expect(patch["customGradient"] == [
            "id": "custom", "primary": "#E8341A", "name": "Custom",
            "bg": "linear-gradient(135deg,#1A0806 0%,#1A0806CC 50%,#E8341A 100%)",
        ])
    }

    @Test func clearingColorSendsNulls() throws {
        var d = BuilderDraft(card: .stub(design: [
            "customPrimary": "#00FF00", "customGradDark": "#000000", "customGradient": ["id": "custom", "primary": "#00FF00"],
        ]))
        #expect(d.hasCustomColor)
        d.clearCustomColor()
        let patch = d.designPatch(catalog: try catalog)
        #expect(patch["customPrimary"] == .null)
        #expect(patch["customGradDark"] == .null)
        #expect(patch["customGradient"] == .null)
        #expect(d.previewDesign()["customPrimary"] == nil)
        // Si nunca tuvo color propio no se manda nada.
        #expect(BuilderDraft(card: nil).designPatch(catalog: try catalog)["customPrimary"] == nil)
    }

    @Test func freeLayoutEditsKeepPositions() throws {
        var d = BuilderDraft(card: .stub(design: [
            "freeElems": [["id": "biz", "x": 40, "y": 60, "visible": true, "fontSize": 15, "color": "#fff", "fontWeight": 800]],
        ]))
        d.updateFreeElem(back: false, id: "biz", primaryColor: "#E8341A") {
            $0.fontSize = 20
            $0.visible = false
            $0.color = "#00FF00"
        }
        let elem = try #require(d.designPatch(catalog: try catalog)["freeElems"]?.arrayFirst)
        #expect(elem["x"] == 40)
        #expect(elem["y"] == 60)
        #expect(elem["fontSize"] == 20)
        #expect(elem["visible"] == false)
        #expect(elem["color"] == "#00FF00")
        #expect(elem["fontWeight"] == 800)
    }

    @Test func turningFreeLayoutOnSeedsWebDefaults() {
        var d = BuilderDraft(card: nil)
        d.setFreeLayout(true, primaryColor: "#123456")
        #expect(d.freeElems.map(\.id) == ["biz", "cardname", "logo", "points", "member", "qr"])
        #expect(d.freeElems.first?.color == "#123456")
        // El reverso se arma al editarlo por primera vez.
        d.updateFreeElem(back: true, id: "biz", primaryColor: "#123456") { $0.visible = false }
        #expect(d.freeElemsBack.map(\.id) == ["biz", "points"])
        #expect(d.freeElemsBack.first?.visible == false)
    }

    @Test func presetKeepsMerchantNames() throws {
        let preset = try #require(try catalog.businessPresets?.first { $0.id == "cafe" })
        var d = BuilderDraft(card: nil)
        d.name = "Mis cafés"
        d.cardName = "Mis cafés"
        d.businessName = "Café Aurora"
        d.apply(preset: preset)
        #expect(d.stampIcon == "coffee")
        #expect(d.palette == "amber")
        #expect(d.businessName == "Café Aurora")
        #expect(d.cardName == "Mis cafés")
    }

    @Test func rewardCountLockedWithActiveMembers() {
        let locked = BuilderDraft(card: .stub())           // stub: 3 clientes
        #expect(locked.isRewardCountLocked)
        #expect(!locked.needsStampCountConfirmation(comparedTo: locked))
        let fresh = BuilderDraft(card: nil)
        #expect(fresh.needsStampCountConfirmation(comparedTo: fresh))
    }

    @Test func previewColorFallsBackToMerchantNotCoral() {
        #expect(BuilderDraft(card: nil).previewPrimaryColor(merchantColor: "#3366FF") == "#3366FF")
        let stored = BuilderDraft(card: .stub(design: ["primaryColor": "#123456"]))
        #expect(stored.previewPrimaryColor(merchantColor: "#3366FF") == "#123456")
        var custom = BuilderDraft(card: nil)
        custom.setGradient(start: "#000000", end: "#00ff00")
        #expect(custom.displayPrimaryColor(merchantColor: "#3366FF") == "#00FF00")
    }

    @Test func previewDesignAddsGoalAndDropsFont() {
        let d = BuilderDraft(card: .stub(pointsForReward: 8, design: ["font": "cinzel", "customFontUrl": "x"]))
        let design = d.previewDesign()
        #expect(design["pointsForReward"] == 8)
        #expect(design["font"] == nil)
        #expect(design["customFontUrl"] == "x")
    }

    @Test func eliteTemplateLockedOnBasic() { #expect(isLocked(.elite, current: .basic)) }

    @Test func tierOrderMatchesWeb() {
        #expect(!isLocked(.free, current: .free))
        #expect(isLocked(.basic, current: .free))
        #expect(!isLocked(.basic, current: .basic))
        #expect(!isLocked(.elite, current: .elite))
        #expect(!isLocked(.basic, current: .elite))
        // Desconocido: bloqueado por seguridad, salvo lo gratis.
        #expect(isLocked(.basic, current: .unknown))
        #expect(isLocked(.unknown, current: .elite))
        #expect(!isLocked(.free, current: .unknown))
        // Enterprise (TIER_ORDER = 3) desbloquea todo; nunca se trata como desconocido.
        #expect(!isLocked(.basic, current: .enterprise))
        #expect(!isLocked(.elite, current: .enterprise))
        #expect(!isLocked(.enterprise, current: .enterprise))
        #expect(isLocked(.enterprise, current: .elite))
        #expect(isLocked(.unknown, current: .enterprise))
    }

    @Test func enterpriseDecodesFromServer() throws {
        let tier = try JSONDecoder.sellio.decode(Tier.self, from: Data(#""enterprise""#.utf8))
        #expect(tier == .enterprise)
    }

    @Test func storedOptionStaysSelectableAbovePlan() throws {
        let catalog = try catalog
        let draft = BuilderDraft(card: .stub(design: ["template": "luxury"]))
        #expect(draft.isStoredOption(key: "template", id: "luxury"))
        #expect(!draft.isStoredOption(key: "template", id: "glass"))
        #expect(!isLocked(.elite, current: .basic, alreadyOnCard: draft.isStoredOption(key: "template", id: "luxury")))
        // Lo que falta vale su default: el estilo "stamps" de una tarjeta de sellos no es un cambio (como el servidor).
        let fresh = BuilderDraft(card: nil)
        #expect(fresh.isStoredOption(key: "pointsStyle", id: "stamps", catalog: catalog))
        #expect(fresh.isStoredOption(key: "stampShape", id: "square", catalog: catalog))
        #expect(!fresh.isStoredOption(key: "stampShape", id: "circle", catalog: catalog))
    }

    @Test func lockedChangeNamesTheHighestPlanOption() throws {
        let catalog = try catalog
        var draft = BuilderDraft(card: .stub(design: ["template": "luxury"]))
        #expect(draft.lockedChange(in: catalog) == nil) // nada cambió
        draft.pattern = "dots"      // elite
        draft.stampShape = "circle" // basic
        let change = try #require(draft.lockedChange(in: catalog))
        #expect(change.tier == .elite)
        #expect(change.label == "Puntos")
        // Una tarjeta nueva con los valores por defecto no cambia nada con plan.
        #expect(BuilderDraft(card: nil).lockedChange(in: catalog) == nil)
    }

    @Test func planNames() {
        #expect(planName(for: .basic) == "Basic")
        #expect(planName(for: .elite) == "Elite")
        #expect(planName(for: .enterprise) == "Enterprise")
    }
}

@Suite struct PreviewPayloadTests {
    private func json(_ payload: PreviewPayload) throws -> [String: Any] {
        let data = try JSONEncoder().encode(payload)
        return try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    @Test func walletViewSendsTheRewardDataTheEmbedNeeds() throws {
        let payload = PreviewPayload(
            design: ["cardType": .string("stamps")], primaryColor: "#E8341A", side: .front, view: .wallet,
            pointsForReward: 10, rewardDescription: "Un café gratis",
            orgName: "Café Aurora", logoUrl: "https://proj.supabase.co/storage/v1/object/public/logos/aurora.png"
        )
        let object = try json(payload)
        #expect(object["orgName"] as? String == "Café Aurora")
        #expect(object["logoUrl"] as? String == "https://proj.supabase.co/storage/v1/object/public/logos/aurora.png")
        #expect(object["view"] as? String == "wallet")
        #expect(object["pointsForReward"] as? Int == 10)
        #expect(object["rewardDescription"] as? String == "Un café gratis")
        #expect(object["side"] as? String == "front")
    }

    @Test func cardViewIsTheDefaultSoTheEmbedKeepsWorkingAsBefore() throws {
        let object = try json(PreviewPayload(design: [:], primaryColor: "#E8341A", side: .back))
        #expect(object["view"] as? String == "card")
        #expect(object["pointsForReward"] == nil)
        #expect(object["orgName"] == nil)
        #expect(object["logoUrl"] == nil)
    }
}

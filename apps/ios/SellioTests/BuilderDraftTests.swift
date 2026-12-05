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
    static func stub(pointsPerCheckin: Int = 1, pointsForReward: Int = 10) -> BuilderDraft {
        var draft = BuilderDraft(card: .stub())
        draft.pointsPerCheckin = pointsPerCheckin
        draft.pointsForReward = pointsForReward
        return draft
    }
}

@Suite struct BuilderDraftTests {
    @Test func designPatchOnlyContainsAppKeys() {
        let d = BuilderDraft(card: .stub(design: ["template": "classic", "freeElems": [["id": "a"]]]))
        #expect(d.designPatch()["freeElems"] == nil)
        #expect(d.designPatch()["template"] == "classic")
    }

    @Test func designPatchNeverCarriesWebOnlyKeys() {
        let d = BuilderDraft(card: .stub(design: [
            "freeLayout": true, "freeElems": [["id": "a"]], "freeElemsBack": [["id": "b"]],
            "customFontUrl": "https://fonts.example/x.css", "customStampUrl": "https://x/s.png",
            "customLayout": "stack", "customGradient": ["id": "g"], "primaryColor": "#123456",
        ]))
        let keys = Set(d.designPatch().keys)
        #expect(keys.isSubset(of: BuilderDraft.designKeys))
        #expect(keys.contains("template"))
        #expect(d.isFreeLayout)
    }

    @Test func readsDesignFromCard() {
        let d = BuilderDraft(card: .stub(design: [
            "template": "luxury", "palette": "teal", "cardType": "points", "font": "cinzel",
            "stampIcon": "coffee", "stampShape": "circle", "showBadge": true, "badgeText": "VIP",
            "showMemberNum": true, "specialEffect": "foil", "gradientStyle": "radial",
            "businessName": "Café Aurora", "cardName": "Club", "pointsStyle": "bar",
        ]))
        #expect(d.template == "luxury")
        #expect(d.palette == "teal")
        #expect(d.cardType == .points)
        #expect(d.font == "cinzel")
        #expect(d.stampIcon == "coffee")
        #expect(d.stampShape == "circle")
        #expect(d.showBadge)
        #expect(d.badgeText == "VIP")
        #expect(d.showMemberNum)
        #expect(d.specialEffect == "foil")
        #expect(d.gradientStyle == "radial")
        #expect(d.businessName == "Café Aurora")
        #expect(d.cardName == "Club")
        #expect(d.pointsStyle == "bar")
        #expect(d.name == "Tarjeta de cafés")
        #expect(d.rewardDescription == "Un café gratis")
    }

    @Test func newDraftUsesWebDefaults() {
        let d = BuilderDraft(card: nil)
        #expect(d.pointsPerCheckin == 1)
        #expect(d.pointsForReward == 10)
        #expect(d.maxMembers == nil)
        #expect(d.cardType == .stamps)
        #expect(d.template == "classic")
        #expect(d.palette == "coral")
        #expect(d.font == "syne")
        #expect(d.stampIcon == "check")
        #expect(d.stampShape == "square")
        #expect(d.designPatch()["showBadge"] == false)
        #expect(!d.isFreeLayout)
    }

    /// El servidor revisa el plan de las opciones que cambian; en una tarjeta nueva todo "cambia". La forma por
    /// defecto de la web (cuadrado) es de Basic, así que si nadie la tocó no se manda (la web pinta igual el cuadrado).
    @Test func newDraftOmitsUntouchedGatedDefaults() {
        var d = BuilderDraft(card: nil)
        #expect(d.designPatch()["stampShape"] == nil)
        #expect(d.designPatch()["template"] == "classic")
        d.stampShape = "circle"
        #expect(d.designPatch()["stampShape"] == "circle")
        let stored = BuilderDraft(card: .stub(design: ["stampShape": "square"]))
        #expect(stored.designPatch()["stampShape"] == "square")
    }

    @Test func rejectsZeroPointsPerVisit() {
        #expect(BuilderDraft.stub(pointsPerCheckin: 0).validationErrors()[.pointsPerCheckin] == "Mínimo 1 punto por visita")
    }

    @Test func validationMessagesMatchServer() {
        var d = BuilderDraft.stub(pointsForReward: 0)
        d.name = "   "
        d.rewardDescription = ""
        let errors = d.validationErrors()
        #expect(errors[.name] == "El nombre es obligatorio")
        #expect(errors[.rewardDescription] == "La descripción de la recompensa es obligatoria")
        #expect(errors[.pointsForReward] == "Mínimo 1 punto para recompensa")
        d.name = String(repeating: "a", count: 61)
        #expect(d.validationErrors()[.name] == "Máximo 60 caracteres")
        #expect(BuilderDraft.stub().validationErrors().isEmpty)
    }

    @Test func inputKeepsCardFieldsAndSendsPatch() {
        let d = BuilderDraft(card: .stub(design: ["freeElems": [["id": "a"]]]))
        let input = d.input()
        #expect(input.description == "Cada café suma un sello.")
        #expect(input.design?["freeElems"] == nil)
        #expect(input.design?["template"] == "classic")
    }

    @Test func previewDesignKeepsWebKeysAndAddsGoal() {
        var d = BuilderDraft(card: .stub(pointsForReward: 8, design: ["freeLayout": true, "freeElems": [["id": "a"]]]))
        d.template = "bold"
        let design = d.previewDesign()
        #expect(design["freeElems"] == [["id": "a"]])
        #expect(design["template"] == "bold")
        #expect(design["pointsForReward"] == 8)
    }

    @Test func previewPrimaryColorFollowsPalette() {
        let palettes = [
            Catalog.Palette(id: "coral", primary: "#E8341A", dark: "#0E0604", bg: "", name: "Coral"),
            Catalog.Palette(id: "teal", primary: "#00A8A0", dark: "#020C0C", bg: "", name: "Teal"),
        ]
        var d = BuilderDraft(card: .stub(design: ["primaryColor": "#123456"]))
        // Coral usa el color del comercio, igual que el builder web.
        #expect(d.previewPrimaryColor(palettes: palettes) == "#123456")
        d.palette = "teal"
        #expect(d.previewPrimaryColor(palettes: palettes) == "#00A8A0")
        #expect(BuilderDraft(card: nil).previewPrimaryColor(palettes: palettes) == "#E8341A")
        #expect(BuilderDraft(card: nil).previewPrimaryColor(palettes: []) == "#E8341A")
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

    @Test func storedOptionStaysSelectableAbovePlan() {
        // La tarjeta ya usa Luxury (Elite) y el plan es Basic: el servidor acepta lo que no cambia.
        let draft = BuilderDraft(card: .stub(design: ["template": "luxury"]))
        #expect(draft.isStoredOption(key: "template", id: "luxury"))
        #expect(!draft.isStoredOption(key: "template", id: "glass"))
        #expect(!isLocked(.elite, current: .basic, alreadyOnCard: draft.isStoredOption(key: "template", id: "luxury")))
        #expect(isLocked(.elite, current: .basic, alreadyOnCard: draft.isStoredOption(key: "template", id: "glass")))
        // Tarjeta nueva: nada está guardado.
        #expect(!BuilderDraft(card: nil).isStoredOption(key: "template", id: "classic"))
    }

    @Test func lockedChangeNamesTheHighestPlanOption() throws {
        let catalog = try JSONDecoder.sellio.decode(Catalog.self, from: fixture("catalog"))
        var draft = BuilderDraft(card: .stub(design: ["template": "luxury", "font": "syne"]))
        #expect(draft.lockedChange(in: catalog) == nil) // nada cambió
        draft.font = "montserrat"   // basic
        draft.template = "glass"    // elite
        let change = try #require(draft.lockedChange(in: catalog))
        #expect(change.tier == .elite)
        #expect(change.label == "Glass")
    }

    @Test func planNames() {
        #expect(planName(for: .basic) == "Basic")
        #expect(planName(for: .elite) == "Elite")
        #expect(planName(for: .enterprise) == "Enterprise")
    }

    @Test func stampSymbols() {
        #expect(StampSymbols.symbol(for: "coffee") == "cup.and.saucer.fill")
        #expect(StampSymbols.symbol(for: "star") == "star.fill")
        #expect(StampSymbols.symbol(for: "heart") == "heart.fill")
        #expect(StampSymbols.symbol(for: "gift") == "gift.fill")
        #expect(StampSymbols.symbol(for: "no-existe") == "circle.fill")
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

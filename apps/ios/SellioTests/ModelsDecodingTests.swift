import Foundation
import Testing
@testable import Sellio

@Suite struct ModelsDecodingTests {
    @Test func decodesMeFixture() throws {
        let me = try JSONDecoder.sellio.decode(Me.self, from: fixture("me"))
        #expect(me.plan == .basic)
        #expect(me.tier == .basic)
        #expect(me.role == .owner)
        #expect(me.billing.managedIn == .web)
        #expect(me.billing.provider == .wompi)
        #expect(me.billing.status == .active)
        #expect(me.billing.cancelAtPeriodEnd == false)
        #expect(me.user.fullName == "Camila Rojas")
        #expect(me.org.slug == "cafe-aurora")
        #expect(me.org.logoUrl == nil)
        #expect(me.trialDaysLeft == nil)
        #expect(me.trialExpired == false)
        let end = try #require(me.billing.currentPeriodEnd)
        #expect(end == Date(timeIntervalSince1970: 1_798_416_000)) // 2026-12-28T00:00:00Z
        #expect(me.limits == PlanLimits(cards: 3, customers: 500))
        #expect(me.usage == PlanUsage(cards: 2, customers: 128))
    }

    @Test func decodesUnlimitedLimitsAsNil() throws {
        let json = ##"{"user":{"id":"u","email":"a@b.co","fullName":null},"org":{"id":"o","name":"N","slug":"n","primaryColor":"#000000"},"role":"owner","plan":"elite","tier":"elite","trialDaysLeft":null,"trialExpired":false,"limits":{"cards":null,"customers":null},"usage":{"cards":7,"customers":2400},"billing":{"provider":null,"status":null,"currentPeriodEnd":null,"managedIn":null}}"##
        let me = try JSONDecoder.sellio.decode(Me.self, from: Data(json.utf8))
        #expect(me.limits == PlanLimits(cards: nil, customers: nil))
        #expect(me.usage == PlanUsage(cards: 7, customers: 2400))        // Servidor anterior: sin org.logoUrl.
        #expect(me.org.logoUrl == nil)
    }

    @Test func decodesTheOrgLogoForTheWalletPreview() throws {
        let json = ##"{"user":{"id":"u","email":"a@b.co","fullName":null},"org":{"id":"o","name":"N","slug":"n","primaryColor":"#000000","logoUrl":"https://proj.supabase.co/storage/v1/object/public/logos/n.png"},"role":"owner","plan":"elite","tier":"elite","trialDaysLeft":null,"trialExpired":false,"billing":{"provider":null,"status":null,"currentPeriodEnd":null,"managedIn":null}}"##
        let me = try JSONDecoder.sellio.decode(Me.self, from: Data(json.utf8))
        #expect(me.org.logoUrl == "https://proj.supabase.co/storage/v1/object/public/logos/n.png")
    }

    @Test func decodesOlderMeWithoutLimitsOrUsage() throws {
        let json = ##"{"user":{"id":"u","email":"a@b.co","fullName":null},"org":{"id":"o","name":"N","slug":"n","primaryColor":"#000000"},"role":"owner","plan":"free","tier":"basic","trialDaysLeft":5,"trialExpired":false,"billing":{"provider":null,"status":null,"currentPeriodEnd":null,"managedIn":null}}"##
        let me = try JSONDecoder.sellio.decode(Me.self, from: Data(json.utf8))
        #expect(me.limits == nil)
        #expect(me.usage == nil)
    }

    @Test func unknownPlanFallsBackToUnknown() throws {
        let json = ##"{"user":{"id":"u","email":"a@b.co","fullName":null},"org":{"id":"o","name":"N","slug":"n","primaryColor":"#000000"},"role":"superhero","plan":"platinum","tier":"platinum","trialDaysLeft":5,"trialExpired":false,"billing":{"provider":null,"status":null,"currentPeriodEnd":null,"managedIn":null}}"##
        let me = try JSONDecoder.sellio.decode(Me.self, from: Data(json.utf8))
        #expect(me.plan == .unknown)
        #expect(me.tier == .unknown)
        #expect(me.role == .unknown)
        #expect(me.user.fullName == nil)
        #expect(me.billing.managedIn == nil)
        #expect(me.billing.provider == nil)
        #expect(me.trialDaysLeft == 5)
    }

    @Test func decodesAppStoreManagedBilling() throws {
        let json = #"{"provider":"apple","status":"past_due","currentPeriodEnd":"2026-12-01T10:15:30Z","managedIn":"app_store"}"#
        let billing = try JSONDecoder.sellio.decode(BillingSummary.self, from: Data(json.utf8))
        #expect(billing.managedIn == .appStore)
        #expect(billing.provider == .apple)
        #expect(billing.status == .pastDue)
        #expect(billing.currentPeriodEnd != nil) // sin fracciones también
    }

    @Test func decodesHomeFixture() throws {
        let home = try JSONDecoder.sellio.decode(HomeData.self, from: fixture("home"))
        #expect(home.visitsToday == 12)
        #expect(home.hasEarnedPoints == true)
        let recent = try #require(home.recent)
        #expect(recent.count == 2)
        #expect(recent[0].customerName == "Laura Gómez")
        #expect(recent[1].customerName == nil)
        #expect(recent[1].reward == "Un café gratis")
        #expect(recent[1].points == -10)
        #expect(recent[0].createdAt == Date(timeIntervalSince1970: 1_796_307_730)) // 2026-12-03T14:22:10Z
    }

    @Test func decodesHomeWithNullFigures() throws {
        let json = #"{"visitsToday":null,"pointsLast7Days":null,"returningLast30Days":null,"totalCustomers":null,"hasEarnedPoints":null,"recent":null}"#
        let home = try JSONDecoder.sellio.decode(HomeData.self, from: Data(json.utf8))
        #expect(home.visitsToday == nil)
        #expect(home.pointsLast7Days == nil)
        #expect(home.returningLast30Days == nil)
        #expect(home.totalCustomers == nil)
        #expect(home.hasEarnedPoints == nil)
        #expect(home.recent == nil)
    }

    @Test func decodesAnalyticsFixture() throws {
        let a = try JSONDecoder.sellio.decode(AnalyticsSummary.self, from: fixture("analytics"))
        #expect(a.totalMembers == 148)
        #expect(a.activityRate == 41)
        #expect(a.txByDayOfWeek.map(\.label) == ["Dom", "Lun"])
        #expect(a.sourceBreakdown.first?.key == "checkin")
        #expect(a.cardStats.first?.name == "Café")
        #expect(a.cohorts.first?.cohortMonth == "2026-10")
        #expect(a.cohorts.first?.m1 == 76.9)
        #expect(a.cohorts.first?.m3 == 22)
    }

    @Test func decodesCatalogFixture() throws {
        let c = try JSONDecoder.sellio.decode(Catalog.self, from: fixture("catalog"))
        #expect(c.templates.count == 14)
        #expect(c.templates.first(where: { $0.id == "luxury" })?.tier == .elite)
        #expect(c.palettes.first?.primary == "#E8341A")
        #expect(c.stampIcons.first(where: { $0.id == "coffee" })?.category == "Cafetería & Snacks")
        #expect(c.fonts?.first?.display == "Syne")
        #expect(c.gradientStyles.map(\.id).contains("sweep"))
        #expect(c.specialEffects.count == 4)
        #expect(c.pointsStyles.first?.tier == .free)
        #expect(c.stampShapes.count == 5)
        // Claves nuevas del catálogo único.
        #expect(c.patterns?.first(where: { $0.id == "dots" })?.tier == .elite)
        #expect(c.gradientCombos?.count == 8)
        #expect(c.badgeOptions?.first == "Cliente VIP")
        #expect(c.badgeMaxLength == 24)
        #expect(c.qrStyles?.map(\.id) == ["simple", "colored", "logo"])
        #expect(c.customLayouts?.count == 3)
        #expect(c.customElements?.count == 6)
        #expect(c.freeElements?.front.first(where: { $0.id == "points" })?.stampsLabel == "Sellos")
        #expect(c.freeElements?.back.first(where: { $0.id == "points" })?.minSize == nil)
        #expect(c.businessPresets?.first(where: { $0.id == "cafe" })?.design["stampIcon"] == "coffee")
        #expect(c.businessPresets?.allSatisfy { $0.design["font"] == nil } == true)
        #expect(c.defaults?["stampShape"] == "square")
        let check = try #require(c.stampIcons.first { $0.id == "check" })
        #expect(check.nodes == [IconNode(tag: "path", attrs: ["d": "M20 6 9 17l-5-5"])])
        #expect(check.keywords?.contains("tick") == true)
        #expect(c.stampIcons.first { $0.id == "custom" }?.nodes == [])
    }

    /// Un servidor anterior (sin `fonts` en uno nuevo, o sin las claves agregadas) decodifica igual.
    @Test func decodesCatalogWithoutOptionalKeys() throws {
        let old = #"""
        {"templates":[{"id":"classic","name":"Classic","tier":"free"}],
         "fonts":[{"id":"syne","display":"Syne","body":"Space Grotesk","name":"Syne","tier":"free"}],
         "palettes":[],"gradientStyles":[],"pointsStyles":[],"stampShapes":[],"specialEffects":[],
         "stampIcons":[{"id":"check","label":"Check","tier":"free","category":"Genéricos"}]}
        """#
        let c = try JSONDecoder.sellio.decode(Catalog.self, from: Data(old.utf8))
        #expect(c.fonts?.count == 1)
        #expect(c.patterns == nil)
        #expect(c.businessPresets == nil)
        #expect(c.stampIcons.first?.nodes == nil)

        let withoutFonts = old.replacingOccurrences(
            of: #""fonts":[{"id":"syne","display":"Syne","body":"Space Grotesk","name":"Syne","tier":"free"}],"#, with: ""
        )
        #expect(try JSONDecoder.sellio.decode(Catalog.self, from: Data(withoutFonts.utf8)).fonts == nil)
    }

    @Test func decodesCardAndKeepsDesignUntouched() throws {
        let data = try fixture("card")
        let card = try JSONDecoder.sellio.decode(Card.self, from: data)
        #expect(card.name == "Tarjeta de cafés")
        #expect(card.maxMembers == nil)
        #expect(card.activeMembers == 42)
        #expect(card.publicUrl.absoluteString == "https://cards.sellio.co/check-in/cafe-aurora")
        #expect(card.design["template"]?.stringValue == "classic")
        #expect(card.design["stampIcon"] == .string("coffee"))

        // Lo que la app no edita debe sobrevivir a un decode -> encode.
        let reencoded = try JSONEncoder.sellio.encode(card.design)
        let again = try JSONDecoder.sellio.decode(JSONValue.self, from: reencoded)
        #expect(again == card.design)
    }

    @Test func decodesCardList() throws {
        let list = try JSONDecoder.sellio.decode(CardList.self, from: fixture("cards"))
        #expect(list.cards.count == 1)
        #expect(list.cards.first?.totalPoints == 318)
        #expect(list.cards.first?.totalScans == 405)
    }

    @Test func cardStatsAreOptionalForOlderServers() throws {
        var object = try #require(try JSONSerialization.jsonObject(with: fixture("card")) as? [String: Any])
        object["totalPoints"] = nil
        object["totalScans"] = nil
        let card = try JSONDecoder.sellio.decode(Card.self, from: JSONSerialization.data(withJSONObject: object))
        #expect(card.totalPoints == nil)
        #expect(card.totalScans == nil)
    }

    @Test func jsonValueRoundTripsNestedStructures() throws {
        let json = #"{"a":null,"b":true,"c":1.5,"d":[1,"x",{"e":false}],"f":{"g":"h"},"n":3}"#
        let value = try JSONDecoder.sellio.decode(JSONValue.self, from: Data(json.utf8))
        #expect(value["a"] == .null)
        #expect(value["b"] == .bool(true))
        #expect(value["n"] == .number(3))
        let data = try JSONEncoder.sellio.encode(value)
        #expect(try JSONDecoder.sellio.decode(JSONValue.self, from: data) == value)
    }

    @Test func cardInputEncodesExplicitNullsAndIntegers() throws {
        let input = CardInput(
            name: "Café", description: nil, pointsPerCheckin: 1, pointsForReward: 10,
            rewardDescription: "Gratis", maxMembers: nil, design: .object(["customFontUrl": .string("https://x/y.woff")])
        )
        let data = try JSONEncoder.sellio.encode(input)
        let text = String(decoding: data, as: UTF8.self)
        #expect(text.contains(#""maxMembers":null"#))
        #expect(text.contains(#""description":null"#))
        #expect(text.contains(#""pointsForReward":10"#))
        #expect(!text.contains("10.0"))
        #expect(text.contains("customFontUrl"))
    }

    @Test func analyticsCohortsAcceptDecimalRetentionAndMonthOnlyDates() throws {
        let json = #"{"totalMembers":1,"newThisMonth":1,"checkinsThisMonth":1,"pointsIssuedThisMonth":1,"redemptionsThisMonth":0,"activeMembers":1,"activityRate":100,"totalCustomers":1,"membersByDay":[],"txByHour":[],"txByDayOfWeek":[],"sourceBreakdown":[],"cardStats":[],"cohorts":[{"cohortMonth":"2026-11","newUsers":13,"m1":76.9,"m2":0,"m3":0}]}"#
        let stats = try JSONDecoder.sellio.decode(AnalyticsSummary.self, from: Data(json.utf8))
        #expect(stats.cohorts[0].m1 == 76.9)
        #expect(StatsView.monthName("2026-11") == "noviembre de 2026")
        #expect(StatsView.retention(76.9, stats.cohorts[0]) == "76,9 %")
    }
}

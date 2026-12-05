import Foundation
import StoreKit
import StoreKitTest
import Testing
@testable import Sellio

extension BillingSummary {
    static let none = BillingSummary(provider: nil, status: nil, currentPeriodEnd: nil, managedIn: nil)
    static let wompiActive = BillingSummary(
        provider: .wompi, status: .active, currentPeriodEnd: planTestDate, managedIn: .web
    )
    static let appleActive = BillingSummary(
        provider: .apple, status: .active, currentPeriodEnd: planTestDate, managedIn: .appStore
    )
}

let planTestDate = Date(timeIntervalSince1970: 1_798_416_000) // 2026-12-28

extension Me {
    static func planStub(
        role: Role = .owner, plan: Plan = .elite, tier: Tier? = nil,
        trialDaysLeft: Int? = nil, trialExpired: Bool = false, billing: BillingSummary,
        limits: PlanLimits? = nil, usage: PlanUsage? = nil
    ) -> Me {
        let base = Me.stub()
        return Me(
            user: base.user, org: base.org, role: role, plan: plan, tier: tier ?? Tier(rawValue: plan.rawValue) ?? .unknown,
            trialDaysLeft: trialDaysLeft, trialExpired: trialExpired, billing: billing,
            limits: limits, usage: usage
        )
    }
}

/// Tienda falsa: devuelve lo programado y cuenta las llamadas.
final class FakeStore: StoreServiceProtocol, @unchecked Sendable {
    var productsResult: Result<[Product], Error> = .success([])
    var purchaseResult: Result<PurchaseOutcome, Error> = .success(.cancelled)
    var restoreResult: Result<[String], Error> = .success([])
    private(set) var purchasedOrgId: UUID?
    private(set) var purchaseCalls = 0

    func products() async throws -> [Product] { try productsResult.get() }
    func purchase(_ p: Product, orgId: UUID) async throws -> PurchaseOutcome {
        purchaseCalls += 1
        purchasedOrgId = orgId
        return try purchaseResult.get()
    }
    func restore() async throws -> [String] { try restoreResult.get() }
    func listenForTransactions() -> Task<Void, Never> { Task {} }
}

@MainActor
@Suite struct PlanModeTests {
    @Test func hidesPurchaseWhenManagedOnWeb() {
        #expect(PlanViewModel.mode(for: .planStub(billing: .wompiActive)) == .managedOnWeb(planName: "Elite", periodEnd: planTestDate))
        #expect(PlanViewModel.mode(for: .planStub(plan: .basic, billing: .wompiActive)) == .managedOnWeb(planName: "Basic", periodEnd: planTestDate))
    }

    @Test func enterpriseWinsOverBilling() {
        #expect(PlanViewModel.mode(for: .planStub(plan: .enterprise, billing: .wompiActive)) == .enterprise)
        #expect(PlanViewModel.mode(for: .planStub(plan: .free, tier: .enterprise, billing: .none)) == .enterprise)
    }

    @Test func appStorePlanIsManagedInAppStore() {
        #expect(PlanViewModel.mode(for: .planStub(plan: .basic, billing: .appleActive)) == .managedInAppStore(planName: "Basic", periodEnd: planTestDate))
    }

    @Test func freePlanIsPurchasable() {
        #expect(PlanViewModel.mode(for: .planStub(plan: .free, billing: .none)) == .purchasable([]))
    }

    @Test func trialDaysText() {
        #expect(PlanViewModel.trialText(for: .planStub(plan: .free, trialDaysLeft: 9, billing: .none)) == "Después sigues en el plan Gratis")
        #expect(PlanViewModel.trialText(for: .planStub(plan: .free, trialDaysLeft: 0, trialExpired: true, billing: .none)) == nil)
        #expect(PlanViewModel.trialText(for: .planStub(plan: .basic, billing: .wompiActive)) == nil)
    }

    @Test func currentPlanTitleShowsEliteTrialThenFree() {
        #expect(PlanViewModel.currentPlanTitle(for: .planStub(plan: .free, tier: .elite, trialDaysLeft: 12, billing: .none)) == "Prueba Elite · 12 días")
        #expect(PlanViewModel.currentPlanTitle(for: .planStub(plan: .free, tier: .elite, trialDaysLeft: 1, billing: .none)) == "Prueba Elite · 1 día")
        #expect(PlanViewModel.currentPlanTitle(for: .planStub(plan: .free, tier: .free, trialDaysLeft: 0, trialExpired: true, billing: .none)) == "Gratis")
        #expect(PlanViewModel.currentPlanTitle(for: .planStub(plan: .basic, billing: .wompiActive)) == "Basic")
    }

    @Test func customerUsageBar() {
        let free = Me.planStub(
            plan: .free, trialExpired: true, billing: .none,
            limits: PlanLimits(cards: 1, customers: 50), usage: PlanUsage(cards: 1, customers: 42)
        )
        #expect(PlanViewModel.customerUsage(for: free) == PlanViewModel.Usage(text: "42 de 50 clientes", fraction: 0.84))
        let basic = Me.planStub(
            plan: .basic, billing: .wompiActive,
            limits: PlanLimits(cards: 3, customers: 500), usage: PlanUsage(cards: 2, customers: 1_200)
        )
        #expect(PlanViewModel.customerUsage(for: basic) == PlanViewModel.Usage(text: "1.200 de 500 clientes", fraction: 1))
        let elite = Me.planStub(billing: .none, limits: PlanLimits(cards: nil, customers: nil), usage: PlanUsage(cards: 9, customers: 9_000))
        #expect(PlanViewModel.customerUsage(for: elite) == nil)
        #expect(PlanViewModel.customerUsage(for: .planStub(plan: .free, billing: .none)) == nil)
    }

    @Test func trialEndedBannerMatchesWeb() {
        #expect(PlanViewModel.trialEndedMessage == "Tu prueba de Elite terminó. Sigues en el plan Gratis: 1 tarjeta y hasta 50 clientes.")
    }

    @Test func offersListTheSameBenefitsAsTheWeb() {
        #expect(PlanView.features(for: .basic) == [
            "3 tarjetas de lealtad", "Hasta 500 clientes", "Más diseños para tu tarjeta", "Estadísticas del panel", "Sin la marca Sellio",
        ])
        #expect(PlanView.features(for: .elite) == [
            "Tarjetas ilimitadas", "Clientes ilimitados", "Todos los diseños, incluidos los Elite",
            "Campañas a Apple Wallet y Google Wallet", "Estadísticas avanzadas",
        ])
    }

    @Test func appStorePastDueAsksToCheckPaymentMethod() {
        let pastDue = BillingSummary(provider: .apple, status: .pastDue, currentPeriodEnd: planTestDate, managedIn: .appStore)
        #expect(PlanViewModel.periodText(for: .planStub(plan: .basic, billing: pastDue)) == PlanViewModel.appStorePastDueMessage)
        #expect(PlanViewModel.periodText(for: .planStub(plan: .basic, billing: .appleActive))?.hasPrefix("Se renueva el ") == true)
        let canceled = BillingSummary(provider: .apple, status: .canceled, currentPeriodEnd: planTestDate, managedIn: .appStore)
        #expect(PlanViewModel.periodText(for: .planStub(plan: .basic, billing: canceled))?.hasPrefix("Activo hasta el ") == true)
        #expect(PlanViewModel.periodText(for: .planStub(plan: .free, billing: .none)) == nil)
    }

    @Test func autoRenewOffShowsActiveUntil() {
        let autoRenewOff = BillingSummary(
            provider: .apple, status: .active, currentPeriodEnd: planTestDate, managedIn: .appStore, cancelAtPeriodEnd: true
        )
        #expect(PlanViewModel.periodText(for: .planStub(plan: .basic, billing: autoRenewOff))?.hasPrefix("Activo hasta el ") == true)
        let autoRenewOn = BillingSummary(
            provider: .apple, status: .active, currentPeriodEnd: planTestDate, managedIn: .appStore, cancelAtPeriodEnd: false
        )
        #expect(PlanViewModel.periodText(for: .planStub(plan: .basic, billing: autoRenewOn))?.hasPrefix("Se renueva el ") == true)
    }

    @Test func onlyOwnersCanPurchase() {
        #expect(PlanViewModel.canPurchase(.planStub(role: .owner, plan: .free, billing: .none)))
        #expect(!PlanViewModel.canPurchase(.planStub(role: .admin, plan: .free, billing: .none)))
    }
}

extension StoreKitSuites {
    @MainActor
    @Suite struct PlanViewModelTests {
        private func offers(current: Plan = .free) async throws -> (session: SKTestSession, offers: [PlanOffer]) {
            let session = try await makeStoreKitSession()
            let products = try await Product.products(for: StoreService.productPlans.keys)
            let me = Me.planStub(plan: current, billing: .none)
            return (session, PlanViewModel.offers(for: me, products: products))
        }

        @Test func offersAreBasicThenEliteWithCurrentMarked() async throws {
            let (session, offers) = try await offers(current: .basic)
            defer { withExtendedLifetime(session) {} }
            #expect(offers.map(\.plan) == [.basic, .elite])
            #expect(offers.map(\.isCurrent) == [true, false])
        }

        @Test func syncedPurchaseRefreshesMe() async throws {
            let (session, offers) = try await offers()
            defer { withExtendedLifetime(session) {} }
            let store = FakeStore()
            store.purchaseResult = .success(.synced(.appleActive))
            var refreshed = 0
            let model = PlanViewModel(store: store, refresh: { refreshed += 1 })

            await model.purchase(offers[0], me: .planStub(plan: .free, billing: .none))
            #expect(refreshed == 1)
            #expect(store.purchasedOrgId == UUID(uuidString: Me.stub().org.id))
            #expect(model.notice == .success("Listo. Tu plan Basic está activo."))
        }

        @Test func serverFailureExplainsPurchaseIsSafe() async throws {
            let (session, offers) = try await offers()
            defer { withExtendedLifetime(session) {} }
            let store = FakeStore()
            store.purchaseResult = .failure(StoreError.syncFailed(.server))
            let model = PlanViewModel(store: store, refresh: {})

            await model.purchase(offers[0], me: .planStub(plan: .free, billing: .none))
            #expect(model.notice == .error(PlanViewModel.syncFailedMessage))
        }

        @Test func managedElsewhereShowsServerMessage() async throws {
            let (session, offers) = try await offers()
            defer { withExtendedLifetime(session) {} }
            let store = FakeStore()
            let message = "Tu negocio ya tiene una suscripción activa con otra cuenta de Apple."
            store.purchaseResult = .failure(StoreError.syncFailed(APIError(code: "managed_elsewhere", message: message)))
            let model = PlanViewModel(store: store, refresh: {})

            await model.purchase(offers[0], me: .planStub(plan: .free, billing: .none))
            #expect(model.notice == .error(message))
        }

        @Test func pendingAndCancelled() async throws {
            let (session, offers) = try await offers()
            defer { withExtendedLifetime(session) {} }
            let store = FakeStore()
            store.purchaseResult = .success(.pending)
            let model = PlanViewModel(store: store, refresh: {})
            await model.purchase(offers[0], me: .planStub(plan: .free, billing: .none))
            #expect(model.notice == .info("Tu compra está pendiente de aprobación."))

            store.purchaseResult = .success(.cancelled)
            await model.purchase(offers[0], me: .planStub(plan: .free, billing: .none))
            #expect(model.notice == nil)
        }

        @Test func nonOwnerCannotPurchase() async throws {
            let (session, offers) = try await offers()
            defer { withExtendedLifetime(session) {} }
            let store = FakeStore()
            let model = PlanViewModel(store: store, refresh: {})
            await model.purchase(offers[0], me: .planStub(role: .admin, plan: .free, billing: .none))
            #expect(store.purchaseCalls == 0)
        }

        @Test func restoreRefreshesMeWhenSomethingWasRestored() async throws {
            let store = FakeStore()
            store.restoreResult = .success(["co.sellio.app.basic.monthly"])
            var refreshed = 0
            let model = PlanViewModel(store: store, refresh: { refreshed += 1 })
            await model.restore()
            #expect(refreshed == 1)
            #expect(model.notice == .success("Recuperamos tu plan."))

            store.restoreResult = .success([])
            await model.restore()
            #expect(refreshed == 1)
            #expect(model.notice == .info("No encontramos compras para recuperar en esta cuenta de Apple."))
        }

        @Test func alreadySyncingSaysItIsBeingActivated() async throws {
            let (session, offers) = try await offers()
            defer { withExtendedLifetime(session) {} }
            let store = FakeStore()
            store.purchaseResult = .failure(StoreError.alreadySyncing)
            let model = PlanViewModel(store: store, refresh: {})
            await model.purchase(offers[0], me: .planStub(plan: .free, billing: .none))
            #expect(model.notice == .info(PlanViewModel.activatingMessage))

            store.restoreResult = .failure(StoreError.alreadySyncing)
            await model.restore()
            #expect(model.notice == .info(PlanViewModel.activatingMessage))
        }

        /// Pull-to-refresh: productos y `/me`.
        @Test func reloadRefreshesMeAndProducts() async throws {
            let store = FakeStore()
            var refreshed = 0
            let model = PlanViewModel(store: store, refresh: { refreshed += 1 })
            await model.reload()
            #expect(refreshed == 1)
            #expect(model.phase == .failed(PlanViewModel.plansNotListed))
        }
    }
}

/// Carga de planes sin `SKTestSession`: distingue "App Store no tiene los planes" de un error de red.
@MainActor
@Suite struct PlanLoadMessageTests {
    private struct Offline: Error {}

    @Test func emptyCatalogSaysPlansAreNotListedYet() async {
        let store = FakeStore()
        store.productsResult = .success([])
        let model = PlanViewModel(store: store, refresh: {})
        await model.load()
        #expect(model.phase == .failed(PlanViewModel.plansNotListed))
    }

    @Test func storeErrorAsksToCheckConnection() async {
        let store = FakeStore()
        store.productsResult = .failure(Offline())
        let model = PlanViewModel(store: store, refresh: {})
        await model.load()
        #expect(model.phase == .failed(PlanViewModel.storeUnavailable))
    }
}

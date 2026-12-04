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
        trialDaysLeft: Int? = nil, billing: BillingSummary
    ) -> Me {
        let base = Me.stub()
        return Me(
            user: base.user, org: base.org, role: role, plan: plan, tier: tier ?? Tier(rawValue: plan.rawValue) ?? .unknown,
            trialDaysLeft: trialDaysLeft, trialExpired: false, billing: billing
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
        #expect(PlanViewModel.trialText(for: .planStub(plan: .free, trialDaysLeft: 9, billing: .none)) == "Te quedan 9 días de prueba")
        #expect(PlanViewModel.trialText(for: .planStub(plan: .free, trialDaysLeft: 1, billing: .none)) == "Te queda 1 día de prueba")
        #expect(PlanViewModel.trialText(for: .planStub(plan: .basic, billing: .wompiActive)) == nil)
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
            #expect(model.phase == .failed(PlanViewModel.storeUnavailable))
        }
    }
}

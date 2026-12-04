import Foundation
import StoreKit
import StoreKitTest
import Testing
@testable import Sellio

/// En algunos entornos (Xcode 27.2, local y CI) `SKTestSession` no puede guardar su configuración
/// (`SKInternalErrorDomain` 3) y StoreKit no devuelve productos. Se comprueba una vez y, si no hay productos,
/// las suites de StoreKit quedan omitidas con su motivo en vez de fallar todas.
enum StoreKitTestEnvironment {
    static let isAvailable = Task<Bool, Never> {
        guard let session = try? SKTestSession(configurationFileNamed: "Sellio") else { return false }
        session.disableDialogs = true
        let products = (try? await Product.products(for: StoreService.productPlans.keys)) ?? []
        return withExtendedLifetime(session) { !products.isEmpty }
    }
}

/// Todo lo que usa `SKTestSession` (estado global de StoreKit) corre en serie dentro de esta suite.
@Suite(
    .serialized,
    .enabled("SKTestSession no entrega productos en este entorno") { await StoreKitTestEnvironment.isAvailable.value }
)
struct StoreKitSuites {}

/// Sesión StoreKit de prueba con `Sellio.storekit`, sin diálogos ni suscripciones activas, y sin transacciones
/// sin terminar de un test anterior (para que cada conteo parta de cero). Cada test la mantiene viva hasta el final.
/// No usa `clearTransactions()`: reinicia los ids en 0 y un id reutilizado puede quedar como ya terminado.
func makeStoreKitSession() async throws -> SKTestSession {
    let session = try SKTestSession(configurationFileNamed: "Sellio")
    session.resetToDefaultState()
    session.disableDialogs = true
    for await leftover in Transaction.unfinished { await leftover.unsafePayloadValue.finish() }
    for id in StoreService.productPlans.keys { try? session.expireSubscription(productIdentifier: id) }
    _ = await settledUnfinishedCount(expecting: 0)
    return session
}

func storeProduct(_ id: String) async throws -> Product {
    let products = try await Product.products(for: [id])
    return try #require(products.first)
}

func unfinishedTransactionsCount() async -> Int {
    var count = 0
    for await _ in Transaction.unfinished { count += 1 }
    return count
}

/// `finish()` se refleja en `Transaction.unfinished` un instante después. Espera hasta 2 s a que el conteo
/// llegue a `expected`; si es distinto de cero, vuelve a contar un poco después para no aceptar un estado de paso.
func settledUnfinishedCount(expecting expected: Int) async -> Int {
    var count = await unfinishedTransactionsCount()
    for _ in 0..<40 where count != expected {
        try? await Task.sleep(for: .milliseconds(50))
        count = await unfinishedTransactionsCount()
    }
    guard count == expected, expected != 0 else { return count }
    try? await Task.sleep(for: .milliseconds(300))
    return await unfinishedTransactionsCount()
}

/// Las pruebas que terminan la transacción simulan la demora real del servidor (`api.delay`): en el entorno de
/// StoreKit Test un `finish()` hecho en el mismo instante en que `purchase()` devuelve a veces no queda registrado.
let appleBillingJSON = Data("""
{ "provider": "apple", "status": "active", "currentPeriodEnd": "2027-01-03T00:00:00.000Z", "managedIn": "app_store" }
""".utf8)

/// Payload (sin verificar) de un JWS: la parte del medio en base64url.
func jwsPayload(_ jws: String) throws -> [String: Any] {
    let parts = jws.split(separator: ".")
    try #require(parts.count == 3)
    var b64 = String(parts[1]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    while b64.count % 4 != 0 { b64 += "=" }
    let data = try #require(Data(base64Encoded: b64))
    return try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
}

func sentSignedTransaction(_ api: ScriptedAPI) throws -> String {
    let body = try #require(api.lastBody("/billing/apple"))
    let json = try #require(try JSONSerialization.jsonObject(with: body) as? [String: String])
    return try #require(json["signedTransaction"])
}

extension StoreKitSuites {
    @Suite struct StoreServiceTests {
        let orgId = UUID(uuidString: "B2F4D8A0-5E6C-4B7A-8C1D-3A9E0F12C345")!

        @Test func loadsBothPlans() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let store = StoreService(api: ScriptedAPI(), canSync: { true })
            let ids = try await store.products().map(\.id)
            #expect(Set(ids) == ["co.sellio.app.basic.monthly", "co.sellio.app.elite.monthly"])
        }

        @Test func purchaseFinishesOnlyAfterServerSync() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", error: APIError.server)
            let store = StoreService(api: api, canSync: { true })
            let basic = try await storeProduct("co.sellio.app.basic.monthly")

            await #expect(throws: StoreError.syncFailed(.server)) {
                _ = try await store.purchase(basic, orgId: orgId)
            }
            #expect(api.callCount("/billing/apple") == 1)
            #expect(await settledUnfinishedCount(expecting: 1) == 1)
        }

        @Test func purchaseSyncedFinishesTransaction() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", data: appleBillingJSON)
            api.delay = .milliseconds(300)
            let store = StoreService(api: api, canSync: { true })
            let basic = try await storeProduct("co.sellio.app.basic.monthly")

            let outcome = try await store.purchase(basic, orgId: orgId)
            guard case .synced(let billing) = outcome else { Issue.record("debió sincronizar: \(outcome)"); return }
            #expect(billing.managedIn == .appStore)
            #expect(await settledUnfinishedCount(expecting: 0) == 0)
        }

        @Test func purchaseSendsOrgIdAsAppAccountToken() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", data: appleBillingJSON)
            api.delay = .milliseconds(300)
            let store = StoreService(api: api, canSync: { true })
            let elite = try await storeProduct("co.sellio.app.elite.monthly")

            _ = try await store.purchase(elite, orgId: orgId)
            let payload = try jwsPayload(try sentSignedTransaction(api))
            #expect((payload["appAccountToken"] as? String)?.lowercased() == orgId.uuidString.lowercased())
            #expect(payload["productId"] as? String == "co.sellio.app.elite.monthly")
            #expect(await settledUnfinishedCount(expecting: 0) == 0)
        }

        @Test func pendingPurchaseIsReportedAndNotSynced() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            session.askToBuyEnabled = true
            let api = ScriptedAPI()
            let store = StoreService(api: api, canSync: { true })
            let basic = try await storeProduct("co.sellio.app.basic.monthly")

            #expect(try await store.purchase(basic, orgId: orgId) == .pending)
            #expect(api.callCount("/billing/apple") == 0)
        }

        @Test func restoreSyncsCurrentEntitlements() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", data: appleBillingJSON)
            _ = try await session.buyProduct(
                identifier: "co.sellio.app.basic.monthly", options: [.appAccountToken(orgId)]
            )
            let store = StoreService(api: api, canSync: { true })

            let restored = try await store.restore()
            #expect(restored == ["co.sellio.app.basic.monthly"])
            #expect(api.callCount("/billing/apple") == 1)
            #expect(try jwsPayload(try sentSignedTransaction(api))["productId"] as? String == "co.sellio.app.basic.monthly")
            #expect(await settledUnfinishedCount(expecting: 0) == 0)
        }

        @Test func updateWithoutSessionStaysUnfinished() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", data: appleBillingJSON)
            let tx = try await session.buyProduct(identifier: "co.sellio.app.basic.monthly", options: [.appAccountToken(orgId)])
            let update = try #require(await Transaction.latest(for: tx.productID))
            let synced = SyncedCounter()
            let store = StoreService(api: api, canSync: { false }, onSynced: { await synced.hit() })

            await store.handle(update)
            #expect(api.callCount("/billing/apple") == 0)
            #expect(await synced.count == 0)
            #expect(await settledUnfinishedCount(expecting: 1) == 1)
        }

        @Test func updateSyncsOnceWhileAlreadyInFlight() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", data: appleBillingJSON)
            api.delay = .milliseconds(200)
            let tx = try await session.buyProduct(identifier: "co.sellio.app.basic.monthly", options: [.appAccountToken(orgId)])
            let update = try #require(await Transaction.latest(for: tx.productID))
            let store = StoreService(api: api, canSync: { true })

            async let first: Void = store.handle(update)
            async let second: Void = store.handle(update)
            _ = await (first, second)
            #expect(api.callCount("/billing/apple") == 1)
            #expect(await settledUnfinishedCount(expecting: 0) == 0)
        }

        @Test func updateServerFailureLeavesItUnfinishedWithoutRetrying() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", error: APIError(code: "managed_elsewhere", message: "Tu plan ya se paga desde la web. Puedes seguir usándolo aquí."))
            let tx = try await session.buyProduct(identifier: "co.sellio.app.basic.monthly", options: [.appAccountToken(orgId)])
            let update = try #require(await Transaction.latest(for: tx.productID))
            let synced = SyncedCounter()
            let store = StoreService(api: api, canSync: { true }, onSynced: { await synced.hit() })

            await store.handle(update)
            #expect(api.callCount("/billing/apple") == 1)
            #expect(await synced.count == 0)
            #expect(await settledUnfinishedCount(expecting: 1) == 1)
        }

        /// Ask to Buy aprobado, reintento automático o renovación: al activarse se avisa para refrescar `/me`.
        @Test func updateSyncSuccessNotifiesOnSynced() async throws {
            let session = try await makeStoreKitSession()
            defer { withExtendedLifetime(session) {} }
            let api = ScriptedAPI()
            api.set("/billing/apple", data: appleBillingJSON)
            api.delay = .milliseconds(300)
            let tx = try await session.buyProduct(identifier: "co.sellio.app.basic.monthly", options: [.appAccountToken(orgId)])
            let update = try #require(await Transaction.latest(for: tx.productID))
            let synced = SyncedCounter()
            let store = StoreService(api: api, canSync: { true }, onSynced: { await synced.hit() })

            await store.handle(update)
            #expect(api.callCount("/billing/apple") == 1)
            #expect(await synced.count == 1)
        }
    }

/// Cuenta las llamadas a `onSynced`.
actor SyncedCounter {
    private(set) var count = 0
    func hit() { count += 1 }
}
}

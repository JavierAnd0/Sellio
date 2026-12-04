import Foundation
import OSLog
import StoreKit

/// Resultado de una compra con StoreKit 2.
enum PurchaseOutcome: Equatable, Sendable {
    /// El servidor activó el plan y la transacción quedó terminada.
    case synced(BillingSummary)
    /// Ask to Buy o confirmación del banco: Apple avisará por `Transaction.updates`.
    case pending
    case cancelled
}

enum StoreError: Error, Equatable {
    /// Apple no pudo verificar la firma de la transacción. No se termina.
    case unverified
    /// La compra quedó en Apple pero el servidor no la activó. La transacción queda sin terminar.
    case syncFailed(APIError)
    /// La misma transacción ya se está mandando al servidor (compra y `Transaction.updates` a la vez).
    case alreadySyncing
}

protocol StoreServiceProtocol: Sendable {
    func products() async throws -> [Product]
    func purchase(_ p: Product, orgId: UUID) async throws -> PurchaseOutcome
    func restore() async throws -> [String]
    func listenForTransactions() -> Task<Void, Never>
}

/// Compras de los planes con StoreKit 2. Una transacción solo se termina (`finish()`) después de que
/// `POST /billing/apple` responde 200; si falla queda sin terminar y Apple la vuelve a entregar en
/// `Transaction.updates` en el próximo arranque.
final class StoreService: StoreServiceProtocol {
    /// Productos del grupo "Planes Sellio" → plan (packages/payments/src/apple/products.ts).
    static let productPlans: [String: Plan] = [
        "co.sellio.app.basic.monthly": .basic,
        "co.sellio.app.elite.monthly": .elite,
    ]

    private let api: APIClientProtocol
    /// `true` si hay una sesión guardada con la que llamar a la API.
    private let canSync: @Sendable () async -> Bool
    /// Se llama cuando una transacción de `Transaction.updates` quedó activada en el servidor
    /// (Ask to Buy aprobado, reintento tras un fallo, renovación), para refrescar `/me`.
    private let onSynced: @Sendable () async -> Void
    private let inFlight = InFlightTransactions()
    private static let log = Logger(subsystem: "co.sellio.app", category: "store")

    init(
        api: APIClientProtocol,
        canSync: @escaping @Sendable () async -> Bool,
        onSynced: @escaping @Sendable () async -> Void = {}
    ) {
        self.api = api
        self.canSync = canSync
        self.onSynced = onSynced
    }

    func products() async throws -> [Product] {
        try await Product.products(for: Self.productPlans.keys).sorted { $0.price < $1.price }
    }

    func purchase(_ p: Product, orgId: UUID) async throws -> PurchaseOutcome {
        switch try await p.purchase(options: [.appAccountToken(orgId)]) {
        case .success(let verification):
            guard case .verified(let transaction) = verification else {
                Self.logUnverified(verification, source: "purchase")
                throw StoreError.unverified
            }
            return .synced(try await sync(transaction, jws: verification.jwsRepresentation))
        case .pending:
            return .pending
        case .userCancelled:
            return .cancelled
        @unknown default:
            return .cancelled
        }
    }

    /// `AppStore.sync()` y luego manda al servidor cada suscripción vigente. Devuelve los productos activados.
    func restore() async throws -> [String] {
        try await AppStore.sync()
        var restored: [String] = []
        var firstError: Error?
        for await verification in Transaction.currentEntitlements {
            guard case .verified(let transaction) = verification else {
                Self.logUnverified(verification, source: "restore")
                continue
            }
            guard Self.productPlans[transaction.productID] != nil else { continue }
            do {
                _ = try await sync(transaction, jws: verification.jwsRepresentation)
                restored.append(transaction.productID)
            } catch {
                firstError = firstError ?? error
            }
        }
        if restored.isEmpty, let firstError { throw firstError }
        return restored
    }

    /// Escucha renovaciones, compras aprobadas (Ask to Buy) y transacciones sin terminar. Se arranca una vez.
    func listenForTransactions() -> Task<Void, Never> {
        Task.detached(priority: .background) { [self] in
            for await update in Transaction.updates {
                await handle(update)
            }
        }
    }

    /// Una transacción que llega por `Transaction.updates`. Sin sesión, o si el servidor falla, queda sin
    /// terminar y no se reintenta aquí (Apple la vuelve a entregar en el próximo arranque).
    func handle(_ update: VerificationResult<Transaction>) async {
        guard case .verified(let transaction) = update else {
            Self.logUnverified(update, source: "updates")
            return
        }
        guard Self.productPlans[transaction.productID] != nil, await canSync() else { return }
        guard (try? await sync(transaction, jws: update.jwsRepresentation)) != nil else { return }
        await onSynced()
    }

    /// Firma que Apple no pudo verificar: no se activa ni se termina, solo queda en el log.
    private static func logUnverified(_ result: VerificationResult<Transaction>, source: String) {
        guard case .unverified(let transaction, let error) = result else { return }
        log.error("Transacción sin verificar (\(source, privacy: .public)) \(transaction.productID, privacy: .public) id \(transaction.id): \(String(describing: error), privacy: .public)")
    }

    private func sync(_ transaction: Transaction, jws: String) async throws -> BillingSummary {
        guard await inFlight.claim(transaction.id) else { throw StoreError.alreadySyncing }
        do {
            let billing = try await api.send(.billingApple(signedTransaction: jws))
            await transaction.finish()
            await inFlight.release(transaction.id)
            return billing
        } catch {
            await inFlight.release(transaction.id)
            throw StoreError.syncFailed(error as? APIError ?? .network)
        }
    }
}

/// Ids de transacciones que se están mandando al servidor, para no mandar la misma dos veces a la vez.
private actor InFlightTransactions {
    private var ids: Set<UInt64> = []

    func claim(_ id: UInt64) -> Bool { ids.insert(id).inserted }
    func release(_ id: UInt64) { ids.remove(id) }
}

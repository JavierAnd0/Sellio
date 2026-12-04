import Foundation
import Observation
import StoreKit

/// Un plan que se puede comprar en la app, con su producto de App Store.
struct PlanOffer: Equatable, Identifiable {
    let plan: Plan
    let product: Product
    let isCurrent: Bool
    var id: String { product.id }
}

@MainActor
@Observable
final class PlanViewModel {
    /// Qué muestra la pestaña según quién cobra el plan.
    enum Mode: Equatable {
        case purchasable([PlanOffer])
        case managedOnWeb(planName: String, periodEnd: Date?)
        case managedInAppStore(planName: String, periodEnd: Date?)
        case enterprise
    }

    enum Notice: Equatable {
        case success(String), info(String), error(String)
    }

    enum Phase: Equatable { case loading, loaded, failed(String) }

    static let syncFailedMessage = "Tu compra quedó registrada en Apple, pero no pudimos activarla todavía. Lo intentaremos de nuevo automáticamente."
    static let ownerOnlyMessage = "Solo el dueño del negocio puede cambiar el plan."
    static let renewalLegalText = "La suscripción se renueva automáticamente cada mes hasta que la canceles. Se cobra a tu cuenta de Apple al confirmar la compra. Puedes cancelarla en cualquier momento desde Administrar suscripción, al menos 24 horas antes de la renovación."

    private(set) var phase: Phase = .loading
    private(set) var products: [Product] = []
    /// Producto que se está comprando (para el indicador del botón).
    private(set) var purchasingID: String?
    private(set) var isRestoring = false
    var notice: Notice?

    @ObservationIgnored private let store: StoreServiceProtocol
    @ObservationIgnored private let refresh: @MainActor () async -> Void

    init(store: StoreServiceProtocol, refresh: @escaping @MainActor () async -> Void) {
        self.store = store
        self.refresh = refresh
    }

    var isBusy: Bool { purchasingID != nil || isRestoring }

    // MARK: Reglas

    static func mode(for me: Me, offers: [PlanOffer] = []) -> Mode {
        if me.plan == .enterprise || me.tier == .enterprise { return .enterprise }
        switch me.billing.managedIn {
        case .web: return .managedOnWeb(planName: planName(me.plan), periodEnd: me.billing.currentPeriodEnd)
        case .appStore: return .managedInAppStore(planName: planName(me.plan), periodEnd: me.billing.currentPeriodEnd)
        case nil: return .purchasable(offers)
        }
    }

    /// Basic y luego Elite, marcando el plan actual.
    static func offers(for me: Me, products: [Product]) -> [PlanOffer] {
        products
            .compactMap { product in StoreService.productPlans[product.id].map { (plan: $0, product: product) } }
            .sorted { $0.plan == .basic && $1.plan != .basic }
            .map { PlanOffer(plan: $0.plan, product: $0.product, isCurrent: $0.plan == me.plan) }
    }

    /// Solo el dueño compra o restaura (el servidor responde 403 a los demás).
    static func canPurchase(_ me: Me) -> Bool { me.role == .owner }

    static func trialText(for me: Me) -> String? {
        guard !me.trialExpired, let days = me.trialDaysLeft, days > 0 else { return nil }
        return days == 1 ? "Te queda 1 día de prueba" : "Te quedan \(days) días de prueba"
    }

    static func planName(_ plan: Plan) -> String {
        switch plan {
        case .free: "Prueba gratuita"
        case .basic: "Basic"
        case .elite: "Elite"
        case .enterprise: "Enterprise"
        case .unknown: "Tu plan"
        }
    }

    // MARK: Acciones

    func load() async {
        if products.isEmpty { phase = .loading }
        do {
            products = try await store.products()
            phase = products.isEmpty ? .failed(Self.storeUnavailable) : .loaded
        } catch {
            phase = .failed(Self.storeUnavailable)
        }
    }

    func purchase(_ offer: PlanOffer, me: Me) async {
        guard Self.canPurchase(me), !isBusy else { return }
        guard let orgId = UUID(uuidString: me.org.id) else {
            notice = .error(Self.purchaseFailed)
            return
        }
        notice = nil
        purchasingID = offer.id
        defer { purchasingID = nil }
        do {
            switch try await store.purchase(offer.product, orgId: orgId) {
            case .synced:
                await refresh()
                notice = .success("Listo. Tu plan \(Self.planName(offer.plan)) está activo.")
            case .pending:
                notice = .info("Tu compra está pendiente de aprobación.")
            case .cancelled:
                break
            }
        } catch {
            notice = .error(Self.message(for: error, fallback: Self.purchaseFailed))
        }
    }

    func restore() async {
        guard !isBusy else { return }
        notice = nil
        isRestoring = true
        defer { isRestoring = false }
        do {
            let restored = try await store.restore()
            if restored.isEmpty {
                notice = .info("No encontramos compras para recuperar en esta cuenta de Apple.")
            } else {
                await refresh()
                notice = .success("Recuperamos tu plan.")
            }
        } catch {
            notice = .error(Self.message(for: error, fallback: "No pudimos restaurar tus compras. Intenta de nuevo."))
        }
    }

    // MARK: Mensajes

    private static let storeUnavailable = "No pudimos cargar los planes de App Store. Revisa tu internet e intenta de nuevo."
    private static let purchaseFailed = "No pudimos completar la compra. Intenta de nuevo."

    private static func message(for error: Error, fallback: String) -> String {
        switch error as? StoreError {
        case .syncFailed(let api) where api.code == "managed_elsewhere" || api.code == "forbidden":
            api.message
        case .syncFailed, .alreadySyncing:
            syncFailedMessage
        case .unverified:
            "No pudimos confirmar la compra con Apple. Intenta de nuevo."
        case nil:
            fallback
        }
    }
}

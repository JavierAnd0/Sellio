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
    static let activatingMessage = "Estamos activando tu compra…"
    static let appStorePastDueMessage = "Apple está intentando cobrar tu suscripción. Revisa tu método de pago en Administrar suscripción."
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

    /// Mismo texto que Facturación en la web (`TRIAL_ENDED_MESSAGE` en apps/web/src/lib/plans.ts).
    static let trialEndedMessage = "Tu prueba de Elite terminó. Sigues en el plan Gratis: 1 tarjeta y hasta 50 clientes."

    /// Prueba vigente: plan free con días de prueba (el tier es Elite).
    static func isTrialRunning(_ me: Me) -> Bool {
        me.plan == .free && !me.trialExpired && (me.trialDaysLeft ?? 0) > 0
    }

    /// "Prueba Elite · N días" durante la prueba; si no, el nombre del plan ("Gratis" al terminarla).
    static func currentPlanTitle(for me: Me) -> String {
        guard isTrialRunning(me), let days = me.trialDaysLeft else { return planName(me.plan) }
        return "Prueba Elite · \(days) \(days == 1 ? "día" : "días")"
    }

    /// Línea bajo el título durante la prueba.
    static func trialText(for me: Me) -> String? {
        isTrialRunning(me) ? "Después sigues en el plan Gratis" : nil
    }

    /// Uso de clientes contra el tope del plan, para la barra de "Tu plan".
    struct Usage: Equatable {
        let text: String
        let fraction: Double
    }

    static func customerUsage(for me: Me) -> Usage? {
        guard let limit = me.limits?.customers, limit > 0, let count = me.usage?.customers else { return nil }
        let fmt: (Int) -> String = { $0.formatted(.number.locale(Locale(identifier: "es_CO"))) }
        return Usage(text: "\(fmt(count)) de \(fmt(limit)) clientes", fraction: min(1, Double(count) / Double(limit)))
    }

    /// Línea bajo el plan: renovación, fin del periodo o cobro pendiente en Apple.
    static func periodText(for me: Me) -> String? {
        let end: Date?
        switch mode(for: me) {
        case .managedInAppStore(_, let periodEnd):
            if me.billing.status == .pastDue { return appStorePastDueMessage }
            end = periodEnd
        case .managedOnWeb(_, let periodEnd):
            end = periodEnd
        default:
            return nil
        }
        guard let end else { return nil }
        let date = end.formatted(.dateTime.day().month(.wide).year().locale(Locale(identifier: "es_CO")))
        let endsWithoutRenewal = me.billing.status == .canceled || me.billing.cancelAtPeriodEnd == true
        return endsWithoutRenewal ? "Activo hasta el \(date)" : "Se renueva el \(date)"
    }

    static func planName(_ plan: Plan) -> String {
        switch plan {
        case .free: "Gratis"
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
            // Lista vacía sin error: App Store respondió, pero los planes no están publicados
            // (aún no existen en App Store Connect para esta app). No es un problema de internet.
            phase = products.isEmpty ? .failed(Self.plansNotListed) : .loaded
        } catch {
            phase = .failed(Self.storeUnavailable)
        }
    }

    /// Pull-to-refresh: vuelve a pedir los productos y `/me` (el plan pudo activarse en segundo plano).
    func reload() async {
        async let products: Void = load()
        await refresh()
        await products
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
            notice = Self.notice(for: error, fallback: Self.purchaseFailed)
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
            notice = Self.notice(for: error, fallback: "No pudimos restaurar tus compras. Intenta de nuevo.")
        }
    }

    // MARK: Mensajes

    static let storeUnavailable = "No pudimos cargar los planes de App Store. Revisa tu internet e intenta de nuevo."
    static let plansNotListed = "Los planes todavía no están disponibles en App Store. Intenta más tarde."
    private static let purchaseFailed = "No pudimos completar la compra. Intenta de nuevo."

    private static func notice(for error: Error, fallback: String) -> Notice {
        switch error as? StoreError {
        case .syncFailed(let api) where api.code == "managed_elsewhere" || api.code == "forbidden":
            .error(api.message)
        case .syncFailed:
            .error(syncFailedMessage)
        // La escucha de `Transaction.updates` ya la está mandando; al activarse refresca `/me`.
        case .alreadySyncing:
            .info(activatingMessage)
        case .unverified:
            .error("No pudimos confirmar la compra con Apple. Intenta de nuevo.")
        case nil:
            .error(fallback)
        }
    }
}

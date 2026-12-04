import StoreKit
import SwiftUI

/// Pestaña Plan: plan actual y, si aplica, compra de Basic/Elite con App Store.
struct PlanView: View {
    let me: Me
    @State var model: PlanViewModel
    var banner: String?
    @State private var showingManage = false

    private var mode: PlanViewModel.Mode {
        PlanViewModel.mode(for: me, offers: PlanViewModel.offers(for: me, products: model.products))
    }

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        if let banner { bannerView(banner) }
                        currentPlan
                        if let notice = model.notice { noticeView(notice) }
                        content
                    }
                    .padding(20)
                }
                .refreshable { await model.load() }
            }
            .navigationTitle("Plan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
        }
        .manageSubscriptionsSheet(isPresented: $showingManage)
        .task { await model.load() }
    }

    // MARK: Plan actual

    private var currentPlan: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Tu plan")
                .font(Theme.body(.footnote, weight: .medium))
                .foregroundStyle(Theme.muted)
            Text(PlanViewModel.planName(me.plan))
                .font(Theme.display(28))
                .foregroundStyle(Theme.fg)
            if let trial = PlanViewModel.trialText(for: me) {
                Text(trial)
                    .font(Theme.body(.subheadline, weight: .medium))
                    .foregroundStyle(Theme.coral)
            }
            if let periodEnd {
                Text(periodEnd)
                    .font(Theme.body(.subheadline))
                    .foregroundStyle(Theme.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .accessibilityElement(children: .combine)
    }

    private var periodEnd: String? {
        switch mode {
        case .managedOnWeb(_, let end?), .managedInAppStore(_, let end?):
            let date = end.formatted(.dateTime.day().month(.wide).year().locale(Locale(identifier: "es_CO")))
            return me.billing.status == .canceled ? "Activo hasta el \(date)" : "Se renueva el \(date)"
        default:
            return nil
        }
    }

    // MARK: Contenido según quién cobra

    @ViewBuilder private var content: some View {
        switch mode {
        case .enterprise:
            EmptyView()
        case .managedOnWeb(let planName, _):
            Text("Tu plan \(planName) se paga desde la web. Aquí puedes usar todo lo que incluye.")
                .font(Theme.body(.body))
                .foregroundStyle(Theme.fg)
                .fixedSize(horizontal: false, vertical: true)
        case .managedInAppStore:
            if me.plan == .basic, let elite = PlanViewModel.offers(for: me, products: model.products).first(where: { $0.plan == .elite }) {
                offerCard(elite, buttonTitle: "Cambiar a Elite")
            }
            storeFooter(showsManage: true)
        case .purchasable(let offers):
            switch model.phase {
            case .loading where offers.isEmpty:
                ProgressView().tint(Theme.coral).frame(maxWidth: .infinity).padding(24)
                    .accessibilityLabel("Cargando planes")
            case .failed(let message) where offers.isEmpty:
                LoadFailedView(message: message) { Task { await model.load() } }
            default:
                ForEach(offers) { offer in offerCard(offer, buttonTitle: "Suscribirme") }
            }
            storeFooter(showsManage: false)
        }
    }

    // MARK: Tarjeta de un plan

    private func offerCard(_ offer: PlanOffer, buttonTitle: String) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(PlanViewModel.planName(offer.plan))
                    .font(Theme.display(22))
                    .foregroundStyle(Theme.fg)
                Spacer()
                if offer.isCurrent {
                    Text("Tu plan actual")
                        .font(Theme.body(.caption, weight: .bold))
                        .foregroundStyle(Theme.success)
                }
            }
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(offer.product.displayPrice)
                    .font(Theme.display(26))
                    .foregroundStyle(Theme.fg)
                Text("/mes")
                    .font(Theme.body(.subheadline))
                    .foregroundStyle(Theme.muted)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("\(offer.product.displayPrice) al mes")
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Self.features(for: offer.plan), id: \.self) { feature in
                    Label {
                        Text(feature).font(Theme.body(.subheadline)).foregroundStyle(Theme.fg)
                    } icon: {
                        Image(systemName: "checkmark").foregroundStyle(Theme.coral)
                    }
                }
            }
            if !PlanViewModel.canPurchase(me) {
                Text(PlanViewModel.ownerOnlyMessage)
                    .font(Theme.body(.footnote))
                    .foregroundStyle(Theme.muted)
            } else if !offer.isCurrent {
                PrimaryButton(title: buttonTitle, isLoading: model.purchasingID == offer.id) {
                    Task { await model.purchase(offer, me: me) }
                }
                .disabled(model.isBusy)
                .accessibilityHint("Plan \(PlanViewModel.planName(offer.plan)), \(offer.product.displayPrice) al mes")
            }
        }
        .padding(20)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(
            RoundedRectangle(cornerRadius: Theme.Radius.card)
                .strokeBorder(offer.isCurrent ? Theme.coral : Theme.surfaceRaised, lineWidth: 1)
        )
    }

    /// Lo que incluye cada plan. Límites del servidor: tarjetas en `createCardAction` (Basic 3),
    /// clientes en `PLAN_CUSTOMER_LIMIT` (Basic 500, Elite sin límite).
    static func features(for plan: Plan) -> [String] {
        switch plan {
        case .basic: ["Hasta 3 tarjetas", "Hasta 500 clientes"]
        case .elite: ["Tarjetas sin límite", "Clientes sin límite", "Estadísticas avanzadas", "Campañas"]
        default: []
        }
    }

    // MARK: Pie: restaurar, administrar, texto legal (requisitos de App Review)

    private func storeFooter(showsManage: Bool) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if PlanViewModel.canPurchase(me) {
                if showsManage {
                    SecondaryButton(title: "Administrar suscripción") { showingManage = true }
                }
                Button {
                    Task { await model.restore() }
                } label: {
                    HStack(spacing: 8) {
                        Text("Restaurar compras")
                        if model.isRestoring { ProgressView().tint(Theme.coral) }
                    }
                    .font(Theme.body(.subheadline, weight: .medium))
                    .foregroundStyle(Theme.coral)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(model.isBusy)
            } else if case .managedInAppStore = mode {
                Text(PlanViewModel.ownerOnlyMessage)
                    .font(Theme.body(.footnote))
                    .foregroundStyle(Theme.muted)
            }
            Text(PlanViewModel.renewalLegalText)
                .font(Theme.body(.footnote))
                .foregroundStyle(Theme.muted)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 24) {
                Link("Términos", destination: Links.terms)
                Link("Privacidad", destination: Links.privacy)
            }
            .font(Theme.body(.footnote, weight: .medium))
            .tint(Theme.coral)
            .foregroundStyle(Theme.coral)
            .frame(minHeight: 44)
        }
    }

    // MARK: Avisos

    private func bannerView(_ text: String) -> some View {
        Text(text)
            .font(Theme.body(.body, weight: .medium))
            .foregroundStyle(Theme.fg)
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surfaceRaised, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
    }

    private func noticeView(_ notice: PlanViewModel.Notice) -> some View {
        let (text, color): (String, Color) = switch notice {
        case .success(let t): (t, Theme.success)
        case .info(let t): (t, Theme.fg)
        case .error(let t): (t, Theme.error)
        }
        return Text(text)
            .font(Theme.body(.subheadline, weight: .medium))
            .foregroundStyle(color)
            .fixedSize(horizontal: false, vertical: true)
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surfaceRaised, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
            .accessibilityAddTraits(.updatesFrequently)
    }
}

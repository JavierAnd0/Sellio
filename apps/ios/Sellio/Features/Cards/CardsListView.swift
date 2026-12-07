import SwiftUI

/// Pestaña Tarjetas: lista con miniatura real, estado y cifras; cada fila abre el detalle de la tarjeta.
struct CardsListView: View {
    @State var model: CardsViewModel
    let env: BuilderEnvironment
    let businessName: String
    /// `/me.limits.cards` (`nil` = sin límite).
    let cardLimit: Int?
    /// `/embed/qr-poster/{id}`.
    let posterURL: (String) -> URL
    /// Token de la sesión para el póster (la página lo pide en el primer pedido).
    let token: @Sendable () async throws -> String

    @State private var path: [CardsRoute] = []

    private var limitState: CardsViewModel.LimitState {
        guard case .loaded(let cards) = model.phase else { return .available }
        return CardsViewModel.limitState(cardCount: cards.count, limit: cardLimit)
    }

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                Theme.bg.ignoresSafeArea()
                content
            }
            .navigationTitle("Tarjetas")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .navigationDestination(for: CardsRoute.self, destination: destination)
        }
        .task { await model.load() }
        // Avisos de la lista (p. ej. "Tarjeta desactivada"); con el editor abierto los muestra el editor.
        .alert(
            model.alert?.title ?? "",
            isPresented: Binding(get: { path.isEmpty && model.alert != nil }, set: { if !$0 { model.alert = nil } }),
            presenting: model.alert
        ) { _ in
            Button("Entendido", role: .cancel) {}
        } message: { alert in
            Text(alert.message)
        }
    }

    @ViewBuilder private func destination(_ route: CardsRoute) -> some View {
        switch route {
        case .new:
            NewCardFlow(model: model, env: env, businessName: businessName) { card in
                // La tarjeta nueva abre su detalle (como la web después de crearla).
                path = [.detail(card.id)]
            }
        case .detail(let id):
            if let card = model.card(id: id) {
                CardDetailView(model: model, card: card, env: env, open: { path.append($0) }) {
                    path.removeAll()
                }
            } else {
                missing
            }
        case .edit(let id):
            if let card = model.card(id: id) {
                CardBuilderView(model: model, editing: card, initialDraft: BuilderDraft(card: card), env: env)
            } else {
                missing
            }
        case .poster(let id):
            if let card = model.card(id: id) {
                QRPosterView(card: card, url: posterURL(id), token: token)
            } else {
                missing
            }
        }
    }

    private var missing: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            EmptyState(title: "No encontramos esta tarjeta", message: "Puede que se haya eliminado.")
        }
    }

    @ViewBuilder private var content: some View {
        switch model.phase {
        case .loading:
            ProgressView().tint(Theme.coral).accessibilityLabel("Cargando")
        case .failed(let message):
            LoadFailedView(message: message) { Task { await model.load() } }
        case .loaded(let cards):
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let error = model.refreshError {
                        Text(error)
                            .font(Theme.body(.footnote))
                            .foregroundStyle(Theme.error)
                    }
                    if case .reached(let limit) = limitState {
                        LimitBanner(message: CardsViewModel.limitMessage(limit), seePlans: env.seePlans)
                    }
                    if cards.isEmpty {
                        EmptyState(title: "Aún no tienes tarjetas", message: "Crea tu primera tarjeta y empieza a fidelizar clientes.")
                    } else {
                        ForEach(cards) { card in
                            CardRow(card: card, env: env) { path.append(.detail(card.id)) }
                        }
                    }
                }
                .padding(20)
            }
            .refreshable { await model.load() }
            .safeAreaInset(edge: .bottom) {
                PrimaryButton(title: "+ Nueva tarjeta") { path.append(.new) }
                    .disabled(limitState != .available)
                    .opacity(limitState == .available ? 1 : 0.45)
                    .accessibilityHint(limitState == .available ? "" : "Llegaste al límite de tarjetas de tu plan")
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .background(Theme.bg)
            }
        }
    }
}

private struct LimitBanner: View {
    let message: String
    let seePlans: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(message, systemImage: "crown")
                .font(Theme.body(.subheadline, weight: .medium))
                .foregroundStyle(Theme.fg)
            Button(action: seePlans) {
                Text("Ver planes")
                    .font(Theme.body(.subheadline, weight: .bold))
                    .foregroundStyle(Theme.coral)
                    .frame(minHeight: 44)
            }
            .buttonStyle(.plain)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surfaceRaised, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card).strokeBorder(Theme.coral.opacity(0.4)))
    }
}

private struct CardRow: View {
    let card: Card
    let env: BuilderEnvironment
    let open: () -> Void

    var body: some View {
        let draft = BuilderDraft(card: card)
        Button(action: open) {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 14) {
                    CardThumbnail(
                        payload: PreviewPayload(
                            design: draft.previewDesign(),
                            primaryColor: draft.previewPrimaryColor(merchantColor: env.merchantColor),
                            side: .front
                        ),
                        pageURL: env.previewURL,
                        placeholderColor: draft.displayPrimaryColor(merchantColor: env.merchantColor)
                    )
                    .frame(width: 112)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(card.name)
                            .font(Theme.body(.body, weight: .bold))
                            .foregroundStyle(Theme.fg)
                            .lineLimit(2)
                            .multilineTextAlignment(.leading)
                        StatusPill(active: card.active)
                        Text(draft.cardType == .stamps ? "\(card.pointsForReward) sellos" : "\(card.pointsForReward) puntos")
                            .font(Theme.body(.footnote))
                            .foregroundStyle(Theme.muted)
                    }
                    Spacer(minLength: 4)
                    Image(systemName: "chevron.right")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                HStack(spacing: 0) {
                    stat("Clientes", card.activeMembers)
                    stat("Puntos", card.totalPoints)
                    stat("Scans", card.totalScans)
                }
            }
            .padding(16)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Abre el detalle de la tarjeta")
    }

    private func stat(_ label: String, _ value: Int?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value.map { $0.formatted(.number.locale(Locale(identifier: "es_CO"))) } ?? "—")
                .font(Theme.body(.headline, weight: .bold))
                .foregroundStyle(Theme.fg)
                .monospacedDigit()
            Text(label)
                .font(Theme.body(.caption))
                .foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

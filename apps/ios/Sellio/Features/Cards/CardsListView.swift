import SwiftUI

/// Pestaña Tarjetas: lista con miniatura, miembros activos y "Compartir link"; abre el builder.
struct CardsListView: View {
    @State var model: CardsViewModel
    let tier: Tier
    let businessName: String
    /// Para la vista "Wallet": el pase real lleva el nombre y el logo del negocio.
    var logoUrl: String?
    let previewURL: URL
    let seePlans: () -> Void

    @State private var target: BuilderTarget?

    /// Qué abre el builder: una tarjeta existente o una nueva.
    struct BuilderTarget: Hashable {
        let card: Card?
        let draft: BuilderDraft
        private let key = UUID()

        static func == (a: Self, b: Self) -> Bool { a.key == b.key }
        func hash(into hasher: inout Hasher) { hasher.combine(key) }
    }

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                content
            }
            .navigationTitle("Tarjetas")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .navigationDestination(item: $target) { target in
                CardBuilderView(
                    model: model, editing: target.card, initialDraft: target.draft,
                    tier: tier, previewURL: previewURL, orgName: businessName, logoUrl: logoUrl, seePlans: seePlans
                )
            }
        }
        .task { await model.load() }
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
                    if cards.isEmpty {
                        EmptyState(title: "Aún no tienes tarjetas", message: "Crea tu primera tarjeta y empieza a fidelizar clientes.")
                    } else {
                        ForEach(cards) { card in
                            CardRow(card: card, colorHex: color(for: card)) { open(card) }
                        }
                    }
                }
                .padding(20)
            }
            .refreshable { await model.load() }
            .safeAreaInset(edge: .bottom) {
                PrimaryButton(title: "+ Nueva tarjeta", action: openNew)
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .background(Theme.bg)
            }
        }
    }

    private func color(for card: Card) -> String {
        BuilderDraft(card: card).displayPrimaryColor(palettes: model.catalog?.palettes ?? [])
    }

    private func open(_ card: Card) {
        target = BuilderTarget(card: card, draft: BuilderDraft(card: card))
    }

    private func openNew() {
        var draft = BuilderDraft(card: nil)
        if !businessName.isEmpty { draft.businessName = businessName }
        target = BuilderTarget(card: nil, draft: draft)
    }
}

private struct CardRow: View {
    let card: Card
    let colorHex: String
    let open: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button(action: open) {
                HStack(spacing: 14) {
                    CardSwatch(colorHex: colorHex, title: card.name, compact: true)
                        .frame(width: 72, height: 72 * CardSwatch.ratio)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(card.name)
                            .font(Theme.body(.body, weight: .bold))
                            .foregroundStyle(Theme.fg)
                            .lineLimit(2)
                            .multilineTextAlignment(.leading)
                        Text(Self.members(card.activeMembers))
                            .font(Theme.body(.footnote))
                            .foregroundStyle(Theme.muted)
                    }
                    Spacer(minLength: 8)
                    Image(systemName: "chevron.right")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                .padding(16)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
            .accessibilityHint("Abre el editor de la tarjeta")

            Divider().overlay(Theme.surfaceRaised)

            ShareLink(item: card.publicUrl, subject: Text(card.name)) {
                Label {
                    Text("Compartir link").foregroundStyle(Theme.fg)
                } icon: {
                    Image(systemName: "square.and.arrow.up").foregroundStyle(Theme.coral)
                }
                    .font(Theme.body(.subheadline, weight: .medium))
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .padding(.horizontal, 16)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Compartir link de \(card.name)")
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
    }

    static func members(_ count: Int) -> String {
        let n = count.formatted(.number.locale(Locale(identifier: "es_CO")))
        return count == 1 ? "1 miembro activo" : "\(n) miembros activos"
    }
}

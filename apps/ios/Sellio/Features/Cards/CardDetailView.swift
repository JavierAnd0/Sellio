import SwiftUI

/// Pantallas de la pestaña Tarjetas.
enum CardsRoute: Hashable {
    case detail(String)
    case edit(String)
    case new
    case poster(String)
}

/// Detalle de una tarjeta (como la página de la tarjeta en la web): vista previa, acciones, cifras y zona de peligro.
struct CardDetailView: View {
    let model: CardsViewModel
    let card: Card
    let env: BuilderEnvironment
    let open: (CardsRoute) -> Void
    let onDeleted: () -> Void

    @State private var showingQR = false
    @State private var deleting: DeleteCardModel?

    /// La versión de la lista: después de editarla, el detalle muestra lo guardado.
    private var current: Card { model.card(id: card.id) ?? card }

    var body: some View {
        let card = current
        let draft = BuilderDraft(card: card)
        ZStack {
            Theme.bg.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    CardPreview(
                        url: env.previewURL,
                        design: draft.previewDesign(),
                        primaryColor: draft.previewPrimaryColor(merchantColor: env.merchantColor),
                        placeholderColor: draft.displayPrimaryColor(merchantColor: env.merchantColor),
                        title: card.name,
                        cardType: draft.cardType,
                        pointsForReward: card.pointsForReward,
                        rewardDescription: card.rewardDescription,
                        orgName: env.orgName,
                        logoUrl: env.logoUrl
                    )
                    .frame(height: 260 + CardPreview.pickerHeight)
                    // A todo el ancho, como en el editor: más angosta, la plantilla parte los sellos en dos filas.
                    .padding(.horizontal, -20)

                    header(card, type: draft.cardType)
                    actions(card)
                    stats(card)
                    dangerZone(card)
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
            .refreshable { await model.load() }
        }
        .navigationTitle(card.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .sheet(isPresented: $showingQR) {
            CheckInQRSheet(card: card).presentationCornerRadius(Theme.Radius.sheet)
        }
        .sheet(item: $deleting) { model in
            DeleteCardSheet(model: model) {
                deleting = nil
                onDeleted()
            }
            .presentationCornerRadius(Theme.Radius.sheet)
            .interactiveDismissDisabled(model.phase == .deleting)
        }
    }

    private func header(_ card: Card, type: BuilderDraft.CardType) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Text(card.name)
                    .font(Theme.display(24))
                    .foregroundStyle(Theme.fg)
                    .lineLimit(2)
                StatusPill(active: card.active)
            }
            Text("\(type == .stamps ? "\(card.pointsForReward) sellos" : "\(card.pointsForReward) puntos") · \(card.rewardDescription)")
                .font(Theme.body(.subheadline))
                .foregroundStyle(Theme.muted)
            if let description = card.description, !description.isEmpty {
                Text(description)
                    .font(Theme.body(.subheadline))
                    .foregroundStyle(Theme.muted)
            }
        }
    }

    private func actions(_ card: Card) -> some View {
        VStack(spacing: 0) {
            ActionRow(title: "Editar diseño", symbol: "paintbrush") { open(.edit(card.id)) }
            Divider().overlay(Theme.surfaceRaised)
            ShareLink(item: card.publicUrl, subject: Text(card.name)) {
                ActionRowLabel(title: "Compartir enlace", symbol: "link")
            }
            .accessibilityLabel("Compartir enlace de \(card.name)")
            Divider().overlay(Theme.surfaceRaised)
            ActionRow(title: "QR de check-in", symbol: "qrcode") { showingQR = true }
            Divider().overlay(Theme.surfaceRaised)
            ActionRow(title: "Póster QR", symbol: "printer") { open(.poster(card.id)) }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
    }

    private func stats(_ card: Card) -> some View {
        HStack(spacing: 10) {
            KpiTile(label: "Clientes", value: card.activeMembers)
            KpiTile(label: "Puntos", value: card.totalPoints)
            KpiTile(label: "Scans", value: card.totalScans)
        }
    }

    private func dangerZone(_ card: Card) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Zona de peligro")
                .font(Theme.body(.subheadline, weight: .bold))
                .foregroundStyle(Theme.error)
                .accessibilityAddTraits(.isHeader)
            Text("Si la tarjeta ya tiene clientes, se desactiva para conservar su historial.")
                .font(Theme.body(.footnote))
                .foregroundStyle(Theme.muted)
            Button {
                deleting = DeleteCardModel(card: card, cards: model)
            } label: {
                Label("Eliminar tarjeta", systemImage: "trash")
                    .font(Theme.body(.headline, weight: .bold))
                    .foregroundStyle(Theme.error)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .overlay(RoundedRectangle(cornerRadius: Theme.Radius.md).strokeBorder(Theme.error.opacity(0.6)))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
    }
}

extension DeleteCardModel: Identifiable {
    nonisolated var id: ObjectIdentifier { ObjectIdentifier(self) }
}

/// "Activa" / "Inactiva", como en la lista de la web.
struct StatusPill: View {
    let active: Bool

    var body: some View {
        Text(active ? "Activa" : "Inactiva")
            .font(Theme.body(.caption, weight: .bold))
            .foregroundStyle(active ? Theme.success : Theme.muted)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background((active ? Theme.success : Theme.muted).opacity(0.15), in: Capsule())
            .accessibilityLabel(active ? "Tarjeta activa" : "Tarjeta inactiva")
    }
}

private struct ActionRow: View {
    let title: String
    let symbol: String
    let action: () -> Void

    var body: some View {
        Button(action: action) { ActionRowLabel(title: title, symbol: symbol) }
            .buttonStyle(.plain)
    }
}

private struct ActionRowLabel: View {
    let title: String
    let symbol: String

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(Theme.coral)
                .frame(width: 24)
                .accessibilityHidden(true)
            Text(title)
                .font(Theme.body(.body, weight: .medium))
                .foregroundStyle(Theme.fg)
            Spacer()
            Image(systemName: "chevron.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Theme.muted)
                .accessibilityHidden(true)
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 52)
        .contentShape(Rectangle())
    }
}

/// La advertencia de la web: consecuencias con el número de clientes y "eliminar tarjeta" escrito para confirmar.
struct DeleteCardSheet: View {
    @Bindable var model: DeleteCardModel
    let onDeleted: () -> Void

    @Environment(\.dismiss) private var dismiss
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("Al eliminar tu tarjeta:")
                        .font(Theme.body(.body, weight: .medium))
                        .foregroundStyle(Theme.fg)
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(model.consequences, id: \.self) { line in
                            HStack(alignment: .top, spacing: 8) {
                                Text("•").foregroundStyle(Theme.coral).accessibilityHidden(true)
                                Text(line).foregroundStyle(Theme.fg)
                            }
                            .font(Theme.body(.subheadline))
                        }
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        Text("¿Seguro que quieres eliminar la tarjeta «\(model.card.name)»?")
                            .font(Theme.body(.subheadline))
                            .foregroundStyle(Theme.fg)
                        Text("Advertencia final: esta acción no se puede deshacer.")
                            .font(Theme.body(.subheadline, weight: .bold))
                            .foregroundStyle(Theme.fg)
                    }
                    VStack(alignment: .leading, spacing: 6) {
                        (Text("Para confirmar, escribe ") + Text(DeleteCardModel.confirmPhrase).bold())
                            .font(Theme.body(.subheadline))
                            .foregroundStyle(Theme.muted)
                        TextField(DeleteCardModel.confirmPhrase, text: $model.typed)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .focused($focused)
                            .submitLabel(.done)
                            .onSubmit { Task { await model.delete() } }
                            .font(Theme.body(.body))
                            .foregroundStyle(Theme.fg)
                            .tint(Theme.coral)
                            .padding(.horizontal, 14)
                            .frame(minHeight: 48)
                            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                            .overlay(
                                RoundedRectangle(cornerRadius: Theme.Radius.input)
                                    .strokeBorder(focused ? Theme.coral : Theme.surfaceRaised)
                            )
                            .accessibilityLabel("Escribe \(DeleteCardModel.confirmPhrase) para confirmar")
                    }
                    if case .failed(let message) = model.phase {
                        FieldError(text: message)
                    }
                    Button {
                        Task { await model.delete() }
                    } label: {
                        ZStack {
                            Text("Sí, eliminar tarjeta").opacity(model.phase == .deleting ? 0 : 1)
                            if model.phase == .deleting { ProgressView().tint(.white) }
                        }
                        .font(Theme.body(.headline, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .background(Theme.coral.opacity(model.canDelete ? 1 : 0.4), in: RoundedRectangle(cornerRadius: Theme.Radius.md))
                    }
                    .buttonStyle(.plain)
                    .disabled(!model.canDelete)
                    .accessibilityValue(model.phase == .deleting ? "Eliminando" : "")
                }
                .padding(20)
            }
            // Con el teclado arriba el botón queda tapado: al deslizar se baja el teclado.
            .scrollDismissesKeyboard(.interactively)
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Advertencia")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { dismiss() }
                        .foregroundStyle(Theme.fg)
                        .disabled(model.phase == .deleting)
                }
            }
        }
        .preferredColorScheme(.dark)
        .sensoryFeedback(.success, trigger: model.phase == .deleted)
        .onChange(of: model.phase) { _, phase in
            if phase == .deleted { onDeleted() }
        }
    }
}

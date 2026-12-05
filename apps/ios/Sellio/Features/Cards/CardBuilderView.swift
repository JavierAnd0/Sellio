import SwiftUI

/// Builder de la tarjeta: vista previa real arriba (fija) y el panel por pasos abajo. "Guardar" siempre visible.
struct CardBuilderView: View {
    let model: CardsViewModel
    /// `nil` = tarjeta nueva.
    let editing: Card?
    let tier: Tier
    let previewURL: URL
    let orgName: String?
    let logoUrl: String?
    let seePlans: () -> Void

    @State private var draft: BuilderDraft
    @State private var initial: BuilderDraft
    @State private var step: BuilderStep = .basic
    @State private var fieldErrors: [BuilderDraft.Field: String] = [:]
    @State private var lockedChoice: LockedChoice?
    @State private var confirmingDiscard = false
    @Environment(\.dismiss) private var dismiss

    init(
        model: CardsViewModel, editing: Card?, initialDraft: BuilderDraft, tier: Tier, previewURL: URL,
        orgName: String? = nil, logoUrl: String? = nil, seePlans: @escaping () -> Void
    ) {
        self.model = model
        self.editing = editing
        self.tier = tier
        self.previewURL = previewURL
        self.orgName = orgName
        self.logoUrl = logoUrl
        self.seePlans = seePlans
        _draft = State(initialValue: initialDraft)
        _initial = State(initialValue: initialDraft)
        Self.styleSegmentedControl()
    }

    static let freeLayoutNotice = "Esta tarjeta usa el modo libre: ajústalo desde el computador. Aquí puedes cambiar el resto."

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            if let catalog = model.catalog {
                editor(catalog)
            } else if let error = model.catalogError {
                LoadFailedView(message: error) { Task { await model.loadCatalog() } }
            } else {
                ProgressView().tint(Theme.coral).accessibilityLabel("Cargando")
            }
        }
        .task { await model.loadCatalog() }
        .navigationTitle(editing == nil ? "Nueva tarjeta" : "Editar tarjeta")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .navigationBarBackButtonHidden(true)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button(action: close) {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(Theme.fg)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .accessibilityLabel("Volver")
            }
        }
        .confirmationDialog("¿Descartar los cambios?", isPresented: $confirmingDiscard, titleVisibility: .visible) {
            Button("Descartar", role: .destructive) { dismiss() }
            Button("Seguir editando", role: .cancel) {}
        }
        .alert(
            lockedChoice.map { "Disponible en el plan \(planName(for: $0.tier))" } ?? "",
            isPresented: Binding(get: { lockedChoice != nil }, set: { if !$0 { lockedChoice = nil } }),
            presenting: lockedChoice
        ) { _ in
            Button("Ver planes", action: seePlans)
            Button("Cerrar", role: .cancel) {}
        } message: { choice in
            Text("«\(choice.label)» es del plan \(planName(for: choice.tier)).")
        }
        .alert(
            model.alert?.title ?? "",
            isPresented: Binding(get: { model.alert != nil }, set: { if !$0 { model.alert = nil } }),
            presenting: model.alert
        ) { alert in
            if alert.showsPlansButton {
                Button("Ver planes", action: seePlans)
            }
            Button("Cerrar", role: .cancel) {}
        } message: { alert in
            Text(alert.message)
        }
    }

    private func editor(_ catalog: Catalog) -> some View {
        let context = BuilderContext(
            catalog: catalog, tier: tier, isStored: { [initial] in initial.isStoredOption(key: $0, id: $1) }
        ) { lockedChoice = $0 }
        return GeometryReader { proxy in
            VStack(spacing: 0) {
                CardPreview(
                    url: previewURL,
                    design: draft.previewDesign(),
                    primaryColor: draft.previewPrimaryColor(palettes: catalog.palettes),
                    title: draft.cardName,
                    cardType: draft.cardType,
                    pointsForReward: draft.pointsForReward,
                    rewardDescription: draft.rewardDescription,
                    orgName: orgName,
                    logoUrl: logoUrl
                )
                // El selector Tarjeta/Wallet va aparte: la vista previa conserva el 40 % del alto.
                .frame(height: proxy.size.height * 0.4 + CardPreview.pickerHeight)

                Picker("Paso", selection: $step) {
                    Text("Básico").tag(BuilderStep.basic)
                    Text("Estilo").tag(BuilderStep.style)
                    Text("Texto").tag(BuilderStep.text)
                    Text(draft.cardType == .stamps ? "Sellos" : "Puntos").tag(BuilderStep.marks)
                }
                .pickerStyle(.segmented)
                .frame(minHeight: 44)
                .padding(.horizontal, 20)
                .padding(.bottom, 12)

                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        if draft.isFreeLayout {
                            Label(Self.freeLayoutNotice, systemImage: "info.circle")
                                .font(Theme.body(.footnote, weight: .medium))
                                .foregroundStyle(Theme.fg)
                                .padding(14)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(Theme.surfaceRaised, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
                        }
                        stepContent(context)
                    }
                    .padding(.horizontal, 20)
                    .padding(.bottom, 24)
                }
                .scrollDismissesKeyboard(.interactively)
            }
        }
        .safeAreaInset(edge: .bottom) {
            PrimaryButton(title: editing == nil ? "Crear tarjeta" : "Guardar", isLoading: model.isSaving, action: save)
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .background(Theme.bg)
        }
        .onChange(of: draft) { _, _ in
            // Al corregir un campo, su error se va.
            if !fieldErrors.isEmpty {
                fieldErrors = fieldErrors.filter { draft.validationErrors()[$0.key] != nil }
            }
        }
    }

    @ViewBuilder private func stepContent(_ context: BuilderContext) -> some View {
        switch step {
        case .basic: BasicStep(draft: $draft, errors: fieldErrors)
        case .style: StyleStep(draft: $draft, context: context)
        case .text: TextStep(draft: $draft, context: context)
        case .marks: MarksStep(draft: $draft, context: context)
        }
    }

    private func close() {
        if draft != initial { confirmingDiscard = true } else { dismiss() }
    }

    private func save() {
        guard !model.isSaving else { return }
        let local = draft.validationErrors()
        guard local.isEmpty else {
            fieldErrors = local
            withAnimation(.easeInOut(duration: 0.2)) { step = .basic }
            return
        }
        Task {
            switch await model.save(draft: draft, editing: editing) {
            case .success:
                initial = draft
                dismiss()
                await model.load()
            case .failure(let error):
                if let name = error.field, let field = BuilderDraft.Field(rawValue: name) {
                    fieldErrors = [field: error.message]
                    withAnimation(.easeInOut(duration: 0.2)) { step = .basic }
                }
            }
        }
    }

    /// El selector de pasos con la tipografía y el coral de Sellio (sin el azul del sistema).
    private static func styleSegmentedControl() {
        let appearance = UISegmentedControl.appearance(whenContainedInInstancesOf: [UINavigationController.self])
        appearance.selectedSegmentTintColor = UIColor(Theme.coral)
        appearance.backgroundColor = UIColor(Theme.surface)
        // Seleccionado: texto en negrilla de 15 pt sobre coral (texto grande, contraste AA ≥ 3:1).
        func font(_ name: String, _ weight: UIFont.Weight) -> UIFont {
            let base = UIFont(name: name, size: 15) ?? .systemFont(ofSize: 15, weight: weight)
            return UIFontMetrics(forTextStyle: .subheadline).scaledFont(for: base)
        }
        appearance.setTitleTextAttributes(
            [.font: font("SpaceGrotesk-Light_Medium", .medium), .foregroundColor: UIColor(Theme.muted)], for: .normal
        )
        appearance.setTitleTextAttributes(
            [.font: font("SpaceGrotesk-Light_Bold", .bold), .foregroundColor: UIColor(Theme.fg)], for: .selected
        )
    }
}

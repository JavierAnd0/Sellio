import SwiftUI

/// Lo que el builder necesita de la sesión y de la app, igual para crear y para editar.
struct BuilderEnvironment {
    let tier: Tier
    /// `/embed/card-preview`.
    let previewURL: URL
    /// `/me.org.name` y `logoUrl`: los usa la vista Wallet (el pase real los lleva).
    let orgName: String?
    let logoUrl: String?
    /// `/me.org.primaryColor`: el color de la tarjeta cuando no tiene uno propio.
    let merchantColor: String
    let seePlans: () -> Void

    /// Solo si `/me` todavía no llegó.
    static let fallbackColor = "#E8341A"
}

/// Builder de la tarjeta: vista previa real arriba (fija) y las secciones de la web abajo. "Guardar" siempre visible.
struct CardBuilderView: View {
    let model: CardsViewModel
    /// `nil` = tarjeta nueva.
    let editing: Card?
    let env: BuilderEnvironment
    /// Se llama con la tarjeta guardada; si no hay, el builder se cierra.
    var onSaved: ((Card) -> Void)?

    @State private var draft: BuilderDraft
    @State private var initial: BuilderDraft
    @State private var section: BuilderSection = .config
    @State private var fieldErrors: [BuilderDraft.Field: String] = [:]
    @State private var lockedChoice: LockedChoice?
    @State private var confirmingDiscard = false
    @State private var confirmingStamps = false
    @Environment(\.dismiss) private var dismiss

    init(model: CardsViewModel, editing: Card?, initialDraft: BuilderDraft, env: BuilderEnvironment, onSaved: ((Card) -> Void)? = nil) {
        self.model = model
        self.editing = editing
        self.env = env
        self.onSaved = onSaved
        _draft = State(initialValue: initialDraft)
        _initial = State(initialValue: initialDraft)
        Self.styleSegmentedControl()
    }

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
        .navigationTitle(editing == nil ? "Nueva tarjeta" : "Editar diseño")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .navigationBarBackButtonHidden(true)
        // Ocultar el botón Atrás apaga también el gesto de volver: se devuelve, y con cambios sin guardar
        // pregunta lo mismo que el botón.
        .swipeBack(isEnabled: draft == initial) { confirmingDiscard = true }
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
        .alert("¿Confirmar \(draft.pointsForReward) sellos?", isPresented: $confirmingStamps) {
            Button("Confirmar \(draft.pointsForReward) sellos") { send() }
            Button("Cancelar", role: .cancel) {}
        } message: {
            Text("Esta acción fija el número de sellos de la tarjeta. Una vez que la tarjeta tenga usuarios activos, no podrás modificar este número.")
        }
        .alert(
            lockedChoice.map { "Disponible en el plan \(planName(for: $0.tier))" } ?? "",
            isPresented: Binding(get: { lockedChoice != nil }, set: { if !$0 { lockedChoice = nil } }),
            presenting: lockedChoice
        ) { _ in
            Button("Ver planes", action: env.seePlans)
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
                Button("Ver planes", action: env.seePlans)
            }
            Button("Cerrar", role: .cancel) {}
        } message: { alert in
            Text(alert.message)
        }
    }

    private func context(_ catalog: Catalog) -> BuilderContext {
        BuilderContext(
            catalog: catalog, tier: env.tier, merchantColor: env.merchantColor, pageURL: env.previewURL,
            isStored: { [initial] in initial.isStoredOption(key: $0, id: $1, catalog: catalog) },
            onLocked: { lockedChoice = $0 },
            uploadStamp: { [model] in await model.uploadStampImage($0) }
        )
    }

    private func editor(_ catalog: Catalog) -> some View {
        let context = context(catalog)
        return GeometryReader { proxy in
            VStack(spacing: 0) {
                CardPreview(
                    url: env.previewURL,
                    design: draft.previewDesign(),
                    primaryColor: draft.previewPrimaryColor(merchantColor: env.merchantColor),
                    placeholderColor: draft.displayPrimaryColor(merchantColor: env.merchantColor),
                    title: draft.cardName,
                    cardType: draft.cardType,
                    pointsForReward: draft.pointsForReward,
                    rewardDescription: draft.rewardDescription,
                    orgName: env.orgName,
                    logoUrl: env.logoUrl
                )
                // El selector Tarjeta/Wallet va aparte: la vista previa conserva un tercio del alto.
                .frame(height: proxy.size.height * 0.34 + CardPreview.pickerHeight)
                // Con el teclado arriba el alto baja: el pase de Wallet no debe tapar las pestañas.
                .clipped()

                SectionTabs(selection: $section, cardType: draft.cardType)
                    .padding(.bottom, 8)

                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        sectionContent(context)
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .padding(.bottom, 24)
                }
                .scrollDismissesKeyboard(.interactively)
                // Cada sección empieza arriba, no donde quedó la anterior.
                .id(section)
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

    @ViewBuilder private func sectionContent(_ context: BuilderContext) -> some View {
        switch section {
        case .config: ConfigSection(draft: $draft, errors: fieldErrors)
        case .templates: TemplatesSection(draft: $draft, context: context)
        case .colors: ColorsSection(draft: $draft, context: context)
        case .elements: ElementsSection(draft: $draft, context: context)
        case .marks: MarksSection(draft: $draft, context: context)
        case .free: FreeLayoutSection(draft: $draft, context: context)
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
            withAnimation(.easeInOut(duration: 0.2)) { section = .config }
            return
        }
        if draft.needsStampCountConfirmation(comparedTo: initial) {
            confirmingStamps = true
        } else {
            send()
        }
    }

    private func send() {
        Task {
            switch await model.save(draft: draft, editing: editing) {
            case .success(let card):
                initial = draft
                if let onSaved { onSaved(card) } else { dismiss() }
            case .failure(let error):
                if let name = error.field, let field = BuilderDraft.Field(rawValue: name) {
                    fieldErrors = [field: error.message]
                    withAnimation(.easeInOut(duration: 0.2)) { section = .config }
                }
            }
        }
    }

    /// Los selectores segmentados con la tipografía y el coral de Sellio (sin el azul del sistema).
    static func styleSegmentedControl() {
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

/// Pestañas de las secciones: una fila que se desplaza (seis no caben en un control segmentado).
private struct SectionTabs: View {
    @Binding var selection: BuilderSection
    let cardType: BuilderDraft.CardType

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(BuilderSection.allCases) { item in
                        let selected = selection == item
                        Button {
                            withAnimation(.easeInOut(duration: 0.15)) { selection = item }
                        } label: {
                            Text(item.title(for: cardType))
                                .font(Theme.body(.subheadline, weight: selected ? .bold : .medium))
                                .foregroundStyle(selected ? Theme.fg : Theme.muted)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 40)
                                .background(selected ? Theme.coral : Theme.surface, in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .id(item)
                        .accessibilityAddTraits(selected ? [.isButton, .isSelected] : .isButton)
                    }
                }
                .padding(.horizontal, 20)
            }
            .onChange(of: selection) { _, now in withAnimation { proxy.scrollTo(now, anchor: .center) } }
        }
        .sensoryFeedback(.selection, trigger: selection)
    }
}

// MARK: - Crear tarjeta

/// El asistente de la web en el teléfono: 1) tipo y nombre, 2) plantilla de negocio opcional, 3) el builder.
struct NewCardFlow: View {
    let model: CardsViewModel
    let env: BuilderEnvironment
    let onCreated: (Card) -> Void

    @State private var draft: BuilderDraft
    @State private var showingPresets = false
    @State private var builderDraft: BuilderDraft?
    @State private var nameError: String?
    @State private var lockedChoice: LockedChoice?

    init(model: CardsViewModel, env: BuilderEnvironment, businessName: String, onCreated: @escaping (Card) -> Void) {
        self.model = model
        self.env = env
        self.onCreated = onCreated
        var draft = BuilderDraft(card: nil)
        draft.name = ""
        if !businessName.isEmpty { draft.businessName = String(businessName.prefix(BuilderDraft.Limits.businessName)) }
        _draft = State(initialValue: draft)
    }

    var body: some View {
        if let builderDraft {
            CardBuilderView(model: model, editing: nil, initialDraft: builderDraft, env: env, onSaved: onCreated)
        } else {
            typeStep
        }
    }

    private var typeStep: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Paso 1 de 2")
                            .font(Theme.body(.footnote, weight: .medium))
                            .foregroundStyle(Theme.coral)
                        Text("¿Qué tipo de tarjeta quieres?")
                            .font(Theme.display(26))
                            .foregroundStyle(Theme.fg)
                        Text("El tipo no se puede cambiar después de crear la tarjeta.")
                            .font(Theme.body(.subheadline))
                            .foregroundStyle(Theme.muted)
                    }
                    VStack(spacing: 12) {
                        TypeChoiceCard(
                            title: "Sellos", subtitle: "Cada visita suma un sello. Al completarlos, el cliente gana su premio.",
                            symbol: "seal.fill", isSelected: draft.cardType == .stamps
                        ) { draft.setCardType(.stamps) }
                        TypeChoiceCard(
                            title: "Puntos", subtitle: "Cada visita suma puntos. Al llegar a la meta, el cliente canjea su premio.",
                            symbol: "star.circle.fill", isSelected: draft.cardType == .points
                        ) { draft.setCardType(.points) }
                    }
                    SellioTextField(
                        label: "Nombre de la tarjeta",
                        text: limited(Binding(get: { draft.name }, set: { draft.name = $0; draft.cardName = $0 }), BuilderDraft.Limits.name),
                        error: nameError
                    )
                }
                .padding(20)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .navigationTitle("Nueva tarjeta")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .safeAreaInset(edge: .bottom) {
            PrimaryButton(title: "Continuar", action: next)
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .background(Theme.bg)
        }
        .task { await model.loadCatalog() }
        .sheet(isPresented: $showingPresets) {
            PresetSheet(
                draft: draft, catalog: model.catalog, env: env,
                choose: { preset in
                    var next = draft
                    if let preset { next.apply(preset: preset) }
                    showingPresets = false
                    builderDraft = next
                },
                onLocked: { lockedChoice = $0 }
            )
            .presentationCornerRadius(Theme.Radius.sheet)
            .alert(
                lockedChoice.map { "Disponible en el plan \(planName(for: $0.tier))" } ?? "",
                isPresented: Binding(get: { lockedChoice != nil }, set: { if !$0 { lockedChoice = nil } }),
                presenting: lockedChoice
            ) { _ in
                Button("Ver planes") {
                    showingPresets = false
                    env.seePlans()
                }
                Button("Cerrar", role: .cancel) {}
            } message: { choice in
                Text("La plantilla «\(choice.label)» es del plan \(planName(for: choice.tier)).")
            }
        }
    }

    private func next() {
        if let error = draft.validationErrors()[.name] {
            nameError = error
            return
        }
        nameError = nil
        // Sin plantillas de negocio en el catálogo (servidor anterior) se va directo al builder.
        if model.catalog?.businessPresets?.isEmpty == false {
            showingPresets = true
        } else {
            builderDraft = draft
        }
    }
}

private struct TypeChoiceCard: View {
    let title: String
    let subtitle: String
    let symbol: String
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(alignment: .top, spacing: 14) {
                Image(systemName: symbol)
                    .font(.system(size: 26, weight: .semibold))
                    .foregroundStyle(isSelected ? Theme.coral : Theme.muted)
                    .frame(width: 40, height: 40)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title)
                        .font(Theme.display(20))
                        .foregroundStyle(Theme.fg)
                    Text(subtitle)
                        .font(Theme.body(.subheadline))
                        .foregroundStyle(Theme.muted)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 22))
                    .foregroundStyle(isSelected ? Theme.coral : Theme.surfaceRaised)
                    .accessibilityHidden(true)
            }
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(isSelected ? Theme.surfaceRaised : Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.card)
                    .strokeBorder(isSelected ? Theme.coral : Theme.surfaceRaised, lineWidth: isSelected ? 2 : 1)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
        .sensoryFeedback(.selection, trigger: isSelected)
    }
}

/// Paso 2: "Empezar con una plantilla de negocio" (las de la web, del tipo elegido) o desde cero.
private struct PresetSheet: View {
    let draft: BuilderDraft
    let catalog: Catalog?
    let env: BuilderEnvironment
    let choose: (Catalog.BusinessPreset?) -> Void
    let onLocked: (LockedChoice) -> Void

    private var presets: [Catalog.BusinessPreset] {
        (catalog?.businessPresets ?? []).filter { $0.cardType == draft.cardType.rawValue }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Paso 2 de 2 · Opcional: después puedes cambiar todo.")
                        .font(Theme.body(.subheadline))
                        .foregroundStyle(Theme.muted)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 16) {
                        ForEach(presets) { preset in tile(preset) }
                    }
                    Button { choose(nil) } label: {
                        Text("Empezar desde cero")
                            .font(Theme.body(.headline, weight: .bold))
                            .foregroundStyle(Theme.fg)
                            .frame(maxWidth: .infinity, minHeight: 52)
                            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.md).strokeBorder(Theme.surfaceRaised))
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                .padding(20)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Empezar con una plantilla de negocio")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
        }
        .preferredColorScheme(.dark)
    }

    private static let presetSymbolFallback = ["utensils-crossed": "fork.knife", "monitor": "desktopcomputer"]

    private func tile(_ preset: Catalog.BusinessPreset) -> some View {
        var preview = draft
        preview.apply(preset: preset)
        let locked = isLocked(preset.tier, current: env.tier)
        let icon = catalog?.stampIcons.first { $0.id == preset.icon }
        return Button {
            if locked { onLocked(LockedChoice(label: preset.name, tier: preset.tier)) } else { choose(preset) }
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                CardThumbnail(
                    payload: PreviewPayload(
                        design: preview.previewDesign(),
                        primaryColor: preview.previewPrimaryColor(merchantColor: env.merchantColor), side: .front
                    ),
                    pageURL: env.previewURL,
                    placeholderColor: preview.displayPrimaryColor(merchantColor: env.merchantColor)
                )
                .overlay(alignment: .topTrailing) { if locked { LockBadge(tier: preset.tier) } }
                HStack(spacing: 6) {
                    if let nodes = icon?.nodes, !nodes.isEmpty {
                        LucideIconView(nodes: nodes).foregroundStyle(Theme.coral).frame(width: 16, height: 16)
                    } else if let symbol = Self.presetSymbolFallback[preset.icon] {
                        // Íconos de plantilla que no están entre los sellos del catálogo.
                        Image(systemName: symbol).font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(Theme.coral).frame(width: 16, height: 16)
                    }
                    Text(preset.name)
                        .font(Theme.body(.subheadline, weight: .bold))
                        .foregroundStyle(locked ? Theme.muted : Theme.fg)
                        .lineLimit(1)
                }
                Text(preset.description)
                    .font(Theme.body(.caption))
                    .foregroundStyle(Theme.muted)
                    .lineLimit(1)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Plantilla \(preset.name), \(preset.description)")
        .accessibilityValue(lockAnnouncement(locked ? preset.tier : nil))
        .accessibilityAddTraits(.isButton)
    }
}

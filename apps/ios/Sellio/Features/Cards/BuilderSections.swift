import PhotosUI
import SwiftUI

/// Secciones del builder (debajo de la vista previa), en el mismo orden que las pestañas de la web.
enum BuilderSection: String, Hashable, CaseIterable, Identifiable {
    case config, templates, colors, elements, marks, free

    var id: String { rawValue }

    func title(for type: BuilderDraft.CardType) -> String {
        switch self {
        case .config: "Configuración"
        case .templates: "Plantillas"
        case .colors: "Colores"
        case .elements: "Elementos"
        case .marks: type == .stamps ? "Sellos" : "Puntos"
        case .free: "Modo libre"
        }
    }
}

/// Opción que el plan actual no permite: la vista muestra "Disponible en el plan …".
struct LockedChoice: Identifiable, Equatable {
    let label: String
    let tier: Tier
    var id: String { label }
}

/// Lo que necesitan las secciones: catálogo, plan, color del negocio y cómo avisar de un candado.
struct BuilderContext {
    let catalog: Catalog
    let tier: Tier
    /// `/me.org.primaryColor`: color de la tarjeta cuando no tiene uno propio.
    let merchantColor: String
    /// `/embed/card-preview`, para las miniaturas.
    let pageURL: URL
    /// `true` si el servidor ve esa opción (`key`, `id`) como sin cambio: sigue disponible aunque sea de otro plan.
    let isStored: (String, String) -> Bool
    /// Se llama al tocar una opción bloqueada.
    let onLocked: (LockedChoice) -> Void
    /// Sube el sello propio y devuelve su URL pública.
    let uploadStamp: (Data) async -> Result<String, APIError>

    func locked(_ required: Tier, key: String, id: String) -> Tier? {
        isLocked(required, current: tier, alreadyOnCard: isStored(key, id)) ? required : nil
    }

    /// Aplica la opción o avisa que está bloqueada. Lo ya elegido, o lo que el servidor ve como sin cambio, se puede
    /// volver a elegir sin aviso.
    func choose(_ label: String, required: Tier, key: String, id: String, alreadySelected: Bool, apply: () -> Void) {
        if alreadySelected { return }
        if isLocked(required, current: tier, alreadyOnCard: isStored(key, id)) {
            onLocked(LockedChoice(label: label, tier: required))
        } else {
            apply()
        }
    }

    /// Payload de una miniatura con este diseño.
    func thumbnailPayload(_ draft: BuilderDraft, design: [String: JSONValue]? = nil) -> PreviewPayload {
        PreviewPayload(
            design: design ?? draft.previewDesign(),
            primaryColor: draft.previewPrimaryColor(merchantColor: merchantColor),
            side: .front
        )
    }
}

// MARK: - Configuración

struct ConfigSection: View {
    @Binding var draft: BuilderDraft
    let errors: [BuilderDraft.Field: String]

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            TypeRow(type: draft.cardType)
            SellioTextField(
                label: "Nombre de la tarjeta", text: limited(nameBinding, BuilderDraft.Limits.name), error: errors[.name]
            )
            SellioTextField(
                label: "Nombre del negocio",
                text: limited($draft.businessName, BuilderDraft.Limits.businessName), error: errors[.businessName]
            )
            SellioTextField(label: "Recompensa", text: $draft.rewardDescription, error: errors[.rewardDescription])
            rewardCount
            DescriptionField(text: $draft.description, error: errors[.description])
            MaxMembersField(maxMembers: $draft.maxMembers, error: errors[.maxMembers])
        }
    }

    @ViewBuilder private var rewardCount: some View {
        switch draft.cardType {
        case .stamps:
            VStack(alignment: .leading, spacing: 6) {
                Stepper(value: $draft.pointsForReward, in: BuilderDraft.Limits.stamps) {
                    HStack {
                        Text("Número de sellos").font(Theme.body(.body)).foregroundStyle(Theme.fg)
                        Spacer()
                        Text("\(draft.pointsForReward)")
                            .font(Theme.body(.body, weight: .bold))
                            .foregroundStyle(draft.isRewardCountLocked ? Theme.muted : Theme.fg)
                            .monospacedDigit()
                    }
                }
                .disabled(draft.isRewardCountLocked)
                .frame(minHeight: 44)
                .accessibilityValue("\(draft.pointsForReward) sellos")
                rewardFootnote
                if let error = errors[.pointsForReward] { FieldError(text: error) }
            }
        case .points:
            VStack(alignment: .leading, spacing: 12) {
                SellioTextField(
                    label: "Puntos por visita", text: number(\.pointsPerCheckin), error: errors[.pointsPerCheckin], kind: .number
                )
                SellioTextField(
                    label: "Puntos para el premio", text: number(\.pointsForReward), error: errors[.pointsForReward], kind: .number
                )
                .disabled(draft.isRewardCountLocked)
                rewardFootnote
            }
        }
    }

    /// Mismos textos que el campo de sellos de la web.
    @ViewBuilder private var rewardFootnote: some View {
        if draft.isRewardCountLocked {
            Label(
                "La tarjeta tiene \(clients(draft.activeMembers)) activos: no puedes cambiar este número.",
                systemImage: "lock.fill"
            )
            .font(Theme.body(.footnote))
            .foregroundStyle(Theme.muted)
        } else if draft.cardType == .stamps {
            Text("Una vez que la tarjeta tenga usuarios activos, este número no podrá cambiarse.")
                .font(Theme.body(.footnote))
                .foregroundStyle(Theme.muted)
        }
    }

    private func clients(_ n: Int) -> String { n == 1 ? "1 cliente" : "\(n) clientes" }

    /// En la web el nombre de la tarjeta y el que se pinta en ella son el mismo campo.
    private var nameBinding: Binding<String> {
        Binding(get: { draft.name }, set: { draft.name = $0; draft.cardName = $0 })
    }

    private func number(_ key: WritableKeyPath<BuilderDraft, Int>) -> Binding<String> {
        Binding(
            get: { draft[keyPath: key] == 0 ? "" : String(draft[keyPath: key]) },
            set: { draft[keyPath: key] = Int($0.filter(\.isNumber).prefix(4)) ?? 0 }
        )
    }
}

/// Corta el texto en el límite de la web (lo que no cabe en la tarjeta no se escribe).
func limited(_ binding: Binding<String>, _ max: Int) -> Binding<String> {
    Binding(get: { binding.wrappedValue }, set: { binding.wrappedValue = String($0.prefix(max)) })
}

/// Tipo de la tarjeta: se elige al crearla y después solo se muestra.
private struct TypeRow: View {
    let type: BuilderDraft.CardType

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: type == .stamps ? "seal" : "star.circle")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Theme.coral)
                .frame(width: 28)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text("Tarjeta de \(type == .stamps ? "sellos" : "puntos")")
                    .font(Theme.body(.body, weight: .bold))
                    .foregroundStyle(Theme.fg)
                Text("El tipo se elige al crear la tarjeta y no se puede cambiar después.")
                    .font(Theme.body(.footnote))
                    .foregroundStyle(Theme.muted)
            }
            Spacer(minLength: 0)
            Image(systemName: "lock.fill")
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(Theme.muted)
                .accessibilityHidden(true)
        }
        .padding(14)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
        .accessibilityElement(children: .combine)
    }
}

private struct DescriptionField: View {
    @Binding var text: String
    let error: String?
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("Descripción (opcional)")
                    .font(Theme.body(.subheadline, weight: .medium))
                    .foregroundStyle(Theme.muted)
                Spacer()
                Text("\(text.count)/\(BuilderDraft.Limits.description)")
                    .font(Theme.body(.caption))
                    .foregroundStyle(Theme.muted)
                    .monospacedDigit()
                    .accessibilityLabel("\(text.count) de \(BuilderDraft.Limits.description) caracteres")
            }
            TextField("", text: limited($text, BuilderDraft.Limits.description), axis: .vertical)
                .lineLimit(3...6)
                .font(Theme.body(.body))
                .foregroundStyle(Theme.fg)
                .tint(Theme.coral)
                .focused($focused)
                .padding(14)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.input)
                        .strokeBorder(error != nil ? Theme.error : focused ? Theme.coral : Theme.surfaceRaised, lineWidth: 1)
                )
                .accessibilityLabel("Descripción")
            if let error { FieldError(text: error) }
        }
    }
}

private struct MaxMembersField: View {
    @Binding var maxMembers: Int?
    let error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            SellioToggle(title: "Limitar clientes", isOn: Binding(
                get: { maxMembers != nil },
                set: { maxMembers = $0 ? (maxMembers ?? 100) : nil }
            ))
            if let value = maxMembers {
                Stepper(value: Binding(get: { value }, set: { maxMembers = $0 }), in: 1...100_000, step: value >= 100 ? 50 : 10) {
                    HStack {
                        Text("Máximo").font(Theme.body(.body)).foregroundStyle(Theme.fg)
                        Spacer()
                        Text(value.formatted(.number.locale(Locale(identifier: "es_CO"))))
                            .font(Theme.body(.body, weight: .bold))
                            .foregroundStyle(Theme.fg)
                            .monospacedDigit()
                    }
                }
                .frame(minHeight: 44)
                .accessibilityValue("\(value) clientes")
            } else {
                Text("Sin límite: cualquier cliente puede unirse.")
                    .font(Theme.body(.footnote))
                    .foregroundStyle(Theme.muted)
            }
            if let error { FieldError(text: error) }
        }
    }
}

// MARK: - Plantillas

struct TemplatesSection: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    /// Igual que la web: `stamp` (solo sellos) y `custom` no van en la grilla; Personalizada va al final.
    private var templates: [Catalog.Template] {
        context.catalog.templates.filter { !["stamp", "custom", "canvas"].contains($0.id) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            StepGroup("Diseño", note: .wallet) {
                ScrollViewReader { proxy in
                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHStack(spacing: 12) {
                            ForEach(templates, id: \.id) { template in
                                tile(id: template.id, name: template.name, tier: template.tier)
                            }
                            tile(id: "custom", name: "Personalizada", tier: .free)
                        }
                        .padding(.vertical, 4)
                        .scrollTargetLayout()
                    }
                    .scrollTargetBehavior(.viewAligned)
                    .onAppear { proxy.scrollTo(draft.template, anchor: .center) }
                }
            }
            if draft.template == "custom" { customOptions }
        }
    }

    private func tile(id: String, name: String, tier: Tier) -> some View {
        var design = draft.previewDesign()
        design["template"] = .string(id)
        let selected = draft.template == id
        let lockedTier = context.locked(tier, key: "template", id: id)
        return Button {
            context.choose(name, required: tier, key: "template", id: id, alreadySelected: selected) {
                draft.template = id
            }
        } label: {
            VStack(spacing: 6) {
                CardThumbnail(
                    payload: context.thumbnailPayload(draft, design: design), pageURL: context.pageURL,
                    placeholderColor: draft.displayPrimaryColor(merchantColor: context.merchantColor),
                    debounce: .milliseconds(400)
                )
                .frame(width: 150)
                .overlay {
                    RoundedRectangle(cornerRadius: 8)
                        .strokeBorder(selected ? Theme.coral : Theme.surfaceRaised, lineWidth: selected ? 2 : 1)
                }
                .overlay(alignment: .topTrailing) { if let lockedTier { LockBadge(tier: lockedTier) } }
                .opacity(lockedTier == nil ? 1 : 0.6)
                Text(name)
                    .font(Theme.body(.caption, weight: selected ? .bold : .medium))
                    .foregroundStyle(selected ? Theme.coral : Theme.muted)
            }
        }
        .buttonStyle(.plain)
        .id(id)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Plantilla \(name)")
        .accessibilityValue(lockAnnouncement(lockedTier))
        .accessibilityAddTraits(selected ? [.isButton, .isSelected] : .isButton)
        .sensoryFeedback(.selection, trigger: selected)
    }

    @ViewBuilder private var customOptions: some View {
        if let layouts = context.catalog.customLayouts, !layouts.isEmpty {
            StepGroup("Distribución") {
                Picker("Distribución", selection: $draft.customLayout) {
                    ForEach(layouts, id: \.id) { Text($0.label).tag($0.id) }
                }
                .pickerStyle(.segmented)
                .frame(minHeight: 44)
            }
        }
        StepGroup("Elementos de la plantilla") {
            VStack(spacing: 0) {
                ForEach(context.catalog.customElements ?? [], id: \.key) { element in
                    SellioToggle(title: element.label, isOn: Binding(
                        get: { draft.customElements[element.key] ?? true },
                        set: { draft.customElements[element.key] = $0 }
                    ))
                }
            }
        }
    }
}

// MARK: - Colores

struct ColorsSection: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            StepGroup("Combinaciones") {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 64), spacing: 12)], alignment: .leading, spacing: 12) {
                    ForEach(context.catalog.gradientCombos ?? [], id: \.id) { combo in
                        ComboSwatch(combo: combo, isSelected: isSelected(combo)) {
                            draft.setGradient(start: combo.start, end: combo.end)
                        }
                    }
                }
            }
            StepGroup("Color propio") {
                VStack(spacing: 4) {
                    HexColorPicker(title: "Inicio del degradado", hex: Binding(
                        get: { draft.gradientStart },
                        set: { draft.setGradient(start: $0, end: draft.gradientEnd(merchantColor: context.merchantColor)) }
                    ))
                    HexColorPicker(title: "Final del degradado", hex: Binding(
                        get: { draft.gradientEnd(merchantColor: context.merchantColor) },
                        set: { draft.setGradient(start: draft.gradientStart, end: $0) }
                    ))
                    if draft.hasCustomColor {
                        Button(role: .destructive) { draft.clearCustomColor() } label: {
                            Label("Quitar color propio", systemImage: "arrow.uturn.backward")
                                .font(Theme.body(.subheadline, weight: .medium))
                                .foregroundStyle(Theme.coral)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        }
                        .accessibilityHint("Vuelve al color de tu negocio")
                    }
                }
            }
            if !draft.freeLayout {
                StepGroup("Estilo de fondo", note: .wallet) {
                    ChipGrid {
                        ForEach(context.catalog.gradientStyles, id: \.id) { style in
                            ChoiceChip(title: style.label, isSelected: draft.gradientStyle == style.id) {
                                draft.gradientStyle = style.id
                            }
                        }
                    }
                    Text("También es el fondo del reverso.")
                        .font(Theme.body(.footnote))
                        .foregroundStyle(Theme.muted)
                }
            }
            if let patterns = context.catalog.patterns, !patterns.isEmpty {
                StepGroup("Patrón", note: .wallet) {
                    ChipGrid {
                        ForEach(patterns, id: \.id) { pattern in
                            let selected = draft.pattern == pattern.id
                            ChoiceChip(
                                title: pattern.label, isSelected: selected,
                                lockedTier: context.locked(pattern.tier, key: "pattern", id: pattern.id)
                            ) {
                                context.choose(pattern.label, required: pattern.tier, key: "pattern", id: pattern.id, alreadySelected: selected) {
                                    draft.pattern = pattern.id
                                }
                            }
                        }
                    }
                }
            }
            StepGroup("Efecto especial", note: .wallet) {
                ChipGrid {
                    ForEach(context.catalog.specialEffects, id: \.id) { effect in
                        ChoiceChip(title: effect.label, isSelected: draft.specialEffect == effect.id) {
                            draft.specialEffect = effect.id
                        }
                    }
                }
            }
        }
    }

    private func isSelected(_ combo: Catalog.GradientCombo) -> Bool {
        draft.customGradDark?.uppercased() == combo.start.uppercased()
            && draft.customPrimary?.uppercased() == combo.end.uppercased()
    }
}

private struct ComboSwatch: View {
    let combo: Catalog.GradientCombo
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 4) {
                RoundedRectangle(cornerRadius: 10)
                    .fill(LinearGradient(
                        colors: [Color(hexString: combo.start) ?? .black, Color(hexString: combo.end) ?? Theme.coral],
                        startPoint: .topLeading, endPoint: .bottomTrailing
                    ))
                    .frame(height: 44)
                    .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(isSelected ? Theme.fg : Theme.surfaceRaised, lineWidth: isSelected ? 2 : 1))
                Text(combo.name)
                    .font(Theme.body(.caption, weight: isSelected ? .bold : .regular))
                    .foregroundStyle(isSelected ? Theme.fg : Theme.muted)
                    .lineLimit(1)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Combinación \(combo.name)")
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
        .sensoryFeedback(.selection, trigger: isSelected)
    }
}

/// `ColorPicker` sin opacidad que lee y escribe `#RRGGBB`.
struct HexColorPicker: View {
    let title: String
    @Binding var hex: String

    var body: some View {
        ColorPicker(selection: Binding(
            get: { Color(cssColor: hex) ?? Theme.coral },
            set: { if let value = $0.hexString { hex = value } }
        ), supportsOpacity: false) {
            Text(title).font(Theme.body(.body)).foregroundStyle(Theme.fg)
        }
        .frame(minHeight: 44)
    }
}

// MARK: - Elementos

struct ElementsSection: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    private var badgeOptions: [String] {
        let options = context.catalog.badgeOptions ?? [BuilderDraft.defaultBadge]
        return options.contains(draft.badgeText) ? options : [draft.badgeText] + options
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            StepGroup("Elementos adicionales") {
                VStack(alignment: .leading, spacing: 8) {
                    SellioToggle(title: "Distintivo", isOn: $draft.showBadge)
                    if draft.showBadge {
                        Picker("Texto del distintivo", selection: Binding(
                            get: { draft.badgeText },
                            set: { draft.badgeText = String($0.prefix(context.catalog.badgeMaxLength ?? BuilderDraft.Limits.badge)) }
                        )) {
                            ForEach(badgeOptions, id: \.self) { Text($0).tag($0) }
                        }
                        .pickerStyle(.menu)
                        .tint(Theme.fg)
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .padding(.horizontal, 8)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                        Text("Sale igual para todos tus clientes, encima de su nombre.")
                            .font(Theme.body(.footnote))
                            .foregroundStyle(Theme.muted)
                    }
                    SellioToggle(title: "Número de miembro", isOn: $draft.showMemberNum)
                }
            }
            if let styles = context.catalog.qrStyles, !styles.isEmpty {
                StepGroup("QR del póster") {
                    Text("Se aplica al póster impreso. En Wallet el QR siempre sale negro sobre blanco.")
                        .font(Theme.body(.footnote))
                        .foregroundStyle(Theme.muted)
                    VStack(spacing: 8) {
                        ForEach(styles, id: \.id) { style in
                            ChoiceChip(title: style.label, isSelected: draft.qrStyle == style.id, fullWidth: true) {
                                draft.qrStyle = style.id
                            }
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Sellos / Puntos

struct MarksSection: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    @State private var showingIcons = false
    @State private var photo: PhotosPickerItem?
    @State private var uploading = false
    @State private var uploadError: String?

    /// Igual que la web: los sellos se ven como sellos o estrellas; los puntos, como número, barra o estrellas.
    private var styles: [Catalog.TieredOption] {
        let ids: Set<String> = draft.cardType == .stamps ? ["stamps", "stars"] : ["number", "bar", "stars"]
        return context.catalog.pointsStyles.filter { ids.contains($0.id) }
    }

    private var customIcon: Catalog.StampIcon? { context.catalog.stampIcons.first { $0.id == "custom" } }
    private var currentIcon: Catalog.StampIcon? { context.catalog.stampIcons.first { $0.id == draft.stampIcon } }

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            StepGroup(draft.cardType == .stamps ? "Display de sellos" : "Display de puntos") {
                ChipGrid {
                    ForEach(styles, id: \.id) { style in
                        let selected = draft.pointsStyle == style.id
                        ChoiceChip(title: style.label, isSelected: selected, lockedTier: context.locked(style.tier, key: "pointsStyle", id: style.id)) {
                            context.choose(style.label, required: style.tier, key: "pointsStyle", id: style.id, alreadySelected: selected) {
                                draft.pointsStyle = style.id
                            }
                        }
                    }
                }
            }
            if draft.cardType == .stamps, draft.pointsStyle != "stars" {
                StepGroup("Forma del sello") {
                    ChipGrid {
                        ForEach(context.catalog.stampShapes, id: \.id) { shape in
                            let selected = draft.stampShape == shape.id
                            ChoiceChip(title: shape.label, isSelected: selected, lockedTier: context.locked(shape.tier, key: "stampShape", id: shape.id)) {
                                context.choose(shape.label, required: shape.tier, key: "stampShape", id: shape.id, alreadySelected: selected) {
                                    draft.stampShape = shape.id
                                }
                            }
                        }
                    }
                }
                StepGroup("Ícono del sello") {
                    iconButton
                    customStamp
                }
            }
        }
        .sheet(isPresented: $showingIcons) {
            StampIconPicker(selected: draft.stampIcon, context: context) { icon in
                draft.stampIcon = icon.id
                showingIcons = false
            }
            .presentationCornerRadius(Theme.Radius.sheet)
        }
        .onChange(of: photo) { _, item in
            guard let item else { return }
            Task { await upload(item) }
        }
    }

    private var iconButton: some View {
        Button { showingIcons = true } label: {
            HStack(spacing: 12) {
                Group {
                    if draft.stampIcon == "custom", let url = draft.customStampUrl.flatMap(URL.init(string:)) {
                        AsyncImage(url: url) { $0.resizable().scaledToFit() } placeholder: { ProgressView() }
                    } else if let nodes = currentIcon?.nodes, !nodes.isEmpty {
                        LucideIconView(nodes: nodes).foregroundStyle(Theme.fg)
                    } else {
                        Image(systemName: "seal").foregroundStyle(Theme.fg)
                    }
                }
                .frame(width: 28, height: 28)
                VStack(alignment: .leading, spacing: 2) {
                    Text(draft.stampIcon == "custom" ? "Imagen propia" : currentIcon?.label ?? draft.stampIcon)
                        .font(Theme.body(.body, weight: .bold))
                        .foregroundStyle(Theme.fg)
                    Text("Cambiar ícono").font(Theme.body(.footnote)).foregroundStyle(Theme.muted)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Theme.muted).accessibilityHidden(true)
            }
            .padding(14)
            .frame(minHeight: 56)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Ícono del sello: \(draft.stampIcon == "custom" ? "imagen propia" : currentIcon?.label ?? draft.stampIcon)")
        .accessibilityHint("Abre la lista de íconos")
    }

    /// Sello propio (Elite): PNG, JPG o WebP de máximo 1 MB, como en la web.
    @ViewBuilder private var customStamp: some View {
        let tier = customIcon?.tier ?? .elite
        let lockedTier = context.locked(tier, key: "stampIcon", id: "custom")
        VStack(alignment: .leading, spacing: 6) {
            if lockedTier != nil {
                ChoiceChip(title: "Subir imagen propia", isSelected: false, lockedTier: lockedTier, fullWidth: true) {
                    context.onLocked(LockedChoice(label: "Imagen propia", tier: tier))
                }
            } else {
                PhotosPicker(selection: $photo, matching: .images) {
                    HStack {
                        Label(uploading ? "Subiendo…" : "Subir imagen propia", systemImage: "photo.badge.plus")
                            .font(Theme.body(.subheadline, weight: .medium))
                            .foregroundStyle(Theme.fg)
                        Spacer()
                        if uploading { ProgressView().tint(Theme.fg) }
                    }
                    .padding(.horizontal, 12)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                    .overlay(RoundedRectangle(cornerRadius: Theme.Radius.input).strokeBorder(Theme.surfaceRaised))
                }
                .disabled(uploading)
            }
            Text("PNG, JPG o WebP, máx. 1 MB.")
                .font(Theme.body(.footnote))
                .foregroundStyle(Theme.muted)
            if let uploadError { FieldError(text: uploadError) }
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        uploading = true
        uploadError = nil
        defer {
            uploading = false
            photo = nil
        }
        guard let data = try? await item.loadTransferable(type: Data.self), let png = StampImage.prepare(data) else {
            uploadError = "No pudimos leer esa imagen. Prueba con otra."
            return
        }
        switch await context.uploadStamp(png) {
        case .success(let url):
            draft.customStampUrl = url
            draft.stampIcon = "custom"
        case .failure(let error):
            uploadError = error.message
        }
    }
}

/// Imagen del sello propio: se reduce a 256 px y se manda como PNG (conserva la transparencia y queda muy por
/// debajo del máximo de 1 MB; el pase la usa a 96 px).
enum StampImage {
    static let side: CGFloat = 256

    static func prepare(_ data: Data) -> Data? {
        guard let image = UIImage(data: data) else { return nil }
        let scale = min(1, side / max(image.size.width, image.size.height))
        let size = CGSize(width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        return resized.pngData()
    }
}

// MARK: - Selector de íconos

/// Hoja con todos los íconos de lucide del catálogo, por categoría y con búsqueda (nombre, palabras clave o
/// categoría, sin importar tildes).
struct StampIconPicker: View {
    let selected: String
    let context: BuilderContext
    let pick: (Catalog.StampIcon) -> Void

    @State private var query = ""
    @Environment(\.dismiss) private var dismiss

    private var sections: [(category: String, icons: [Catalog.StampIcon])] {
        let icons = context.catalog.stampIcons.filter { $0.id != "custom" && matches($0) }
        var order: [String] = []
        var grouped: [String: [Catalog.StampIcon]] = [:]
        for icon in icons {
            if grouped[icon.category] == nil { order.append(icon.category) }
            grouped[icon.category, default: []].append(icon)
        }
        return order.map { ($0, grouped[$0] ?? []) }
    }

    private func matches(_ icon: Catalog.StampIcon) -> Bool {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return true }
        let haystack = [icon.label, icon.id, icon.keywords ?? "", icon.category].joined(separator: " ")
        return haystack.range(of: q, options: [.caseInsensitive, .diacriticInsensitive]) != nil
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 20, pinnedViews: [.sectionHeaders]) {
                    ForEach(sections, id: \.category) { section in
                        Section {
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 64), spacing: 10)], spacing: 10) {
                                ForEach(section.icons, id: \.id) { icon in tile(icon) }
                            }
                        } header: {
                            Text(section.category)
                                .font(Theme.body(.subheadline, weight: .bold))
                                .foregroundStyle(Theme.muted)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.vertical, 6)
                                .background(Theme.bg)
                                .accessibilityAddTraits(.isHeader)
                        }
                    }
                    if sections.isEmpty {
                        Text("No encontramos íconos con «\(query)».")
                            .font(Theme.body(.body))
                            .foregroundStyle(Theme.muted)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 40)
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 24)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Ícono del sello")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Buscar ícono")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }.foregroundStyle(Theme.fg)
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func tile(_ icon: Catalog.StampIcon) -> some View {
        let isSelected = selected == icon.id
        let lockedTier = context.locked(icon.tier, key: "stampIcon", id: icon.id)
        return Button {
            context.choose(icon.label, required: icon.tier, key: "stampIcon", id: icon.id, alreadySelected: isSelected) {
                pick(icon)
            }
            if isSelected { dismiss() }
        } label: {
            VStack(spacing: 4) {
                LucideIconView(nodes: icon.nodes ?? [])
                    .foregroundStyle(lockedTier == nil ? Theme.fg : Theme.muted)
                    .frame(width: 26, height: 26)
                    .frame(maxWidth: .infinity, minHeight: 56)
                    .background(isSelected ? Theme.surfaceRaised : Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                    .overlay(
                        RoundedRectangle(cornerRadius: Theme.Radius.input)
                            .strokeBorder(isSelected ? Theme.coral : Theme.surfaceRaised, lineWidth: isSelected ? 1.5 : 1)
                    )
                    .overlay(alignment: .topTrailing) {
                        if lockedTier != nil {
                            Image(systemName: "lock.fill")
                                .font(.system(size: 9, weight: .bold))
                                .foregroundStyle(Theme.muted)
                                .padding(5)
                        }
                    }
                Text(icon.label)
                    .font(Theme.body(.caption2))
                    .foregroundStyle(Theme.muted)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(icon.label)
        .accessibilityValue(lockAnnouncement(lockedTier))
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
    }
}

// MARK: - Modo libre

/// La web arrastra los elementos sobre la tarjeta; en el teléfono no hay lienzo: aquí se prenden o apagan,
/// y se cambia su tamaño y color. Las posiciones quedan como están.
struct FreeLayoutSection: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    private var primary: String { draft.displayPrimaryColor(merchantColor: context.merchantColor) }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack(alignment: .top) {
                SellioToggle(title: "Modo libre", isOn: Binding(
                    get: { draft.freeLayout },
                    set: { draft.setFreeLayout($0, primaryColor: primary) }
                ))
            }
            WalletNoteLabel()
            if draft.freeLayout, let elements = context.catalog.freeElements {
                StepGroup("Elementos del frente") {
                    elementList(elements.front, back: false)
                }
                if draft.cardType == .stamps {
                    StepGroup("Elementos del reverso") {
                        elementList(elements.back, back: true)
                    }
                }
            }
            Label("Las posiciones de los elementos se acomodan desde el computador.", systemImage: "desktopcomputer")
                .font(Theme.body(.footnote))
                .foregroundStyle(Theme.muted)
        }
    }

    private func elementList(_ options: [Catalog.FreeElement], back: Bool) -> some View {
        let shown = draft.freeElemsShown(back: back, primaryColor: primary)
        return VStack(spacing: 10) {
            ForEach(shown) { element in
                if let option = options.first(where: { $0.id == element.id }) {
                    FreeElementRow(
                        element: element, option: option, isStamps: draft.cardType == .stamps
                    ) { change in
                        draft.updateFreeElem(back: back, id: element.id, primaryColor: primary, change)
                    }
                }
            }
        }
    }
}

private struct FreeElementRow: View {
    let element: FreeElem
    let option: Catalog.FreeElement
    let isStamps: Bool
    let update: ((inout FreeElem) -> Void) -> Void

    private var label: String { isStamps ? option.stampsLabel ?? option.label : option.label }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            SellioToggle(title: label, isOn: Binding(get: { element.visible }, set: { v in update { $0.visible = v } }))
            if element.visible {
                if let min = option.minSize, let max = option.maxSize, max > min {
                    HStack(spacing: 10) {
                        Text("Tamaño").font(Theme.body(.footnote)).foregroundStyle(Theme.muted)
                        Slider(
                            value: Binding(
                                get: { Swift.min(Swift.max(element.fontSize, Double(min)), Double(max)) },
                                set: { v in update { $0.fontSize = v } }
                            ),
                            in: Double(min)...Double(max), step: 1
                        )
                        .tint(Theme.coral)
                        .accessibilityLabel("Tamaño de \(label)")
                        Text("\(Int(element.fontSize))")
                            .font(Theme.body(.footnote, weight: .medium))
                            .foregroundStyle(Theme.fg)
                            .monospacedDigit()
                            .frame(minWidth: 28, alignment: .trailing)
                    }
                }
                if option.colorEditable {
                    HexColorPicker(title: "Color", hex: Binding(get: { element.color }, set: { v in update { $0.color = v } }))
                }
            }
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
    }
}

// MARK: - Piezas

/// Aviso de que el control no cambia el pase de Apple/Google Wallet (solo la tarjeta y el póster).
struct WalletNoteLabel: View {
    var body: some View {
        Label("No se ve en Wallet", systemImage: "wallet.pass")
            .font(Theme.body(.caption, weight: .medium))
            .foregroundStyle(Theme.muted)
            .accessibilityLabel("Este ajuste no se ve en el pase de Wallet")
    }
}

struct StepGroup<Content: View>: View {
    enum Note { case wallet }

    let title: String
    var note: Note?
    @ViewBuilder let content: Content

    init(_ title: String, note: Note? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.note = note
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(title)
                    .font(Theme.body(.subheadline, weight: .medium))
                    .foregroundStyle(Theme.muted)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 8)
                if note == .wallet { WalletNoteLabel() }
            }
            content
        }
    }
}

struct ChipGrid<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], alignment: .leading, spacing: 10) {
            content
        }
    }
}

struct FieldError: View {
    let text: String

    var body: some View {
        Text(text)
            .font(Theme.body(.footnote))
            .foregroundStyle(Theme.error)
            .accessibilityLabel("Error: \(text)")
    }
}

struct LockBadge: View {
    let tier: Tier

    var body: some View {
        Label(planName(for: tier), systemImage: "lock.fill")
            .font(Theme.body(.caption2, weight: .bold))
            .foregroundStyle(Theme.fg)
            .padding(.horizontal, 6)
            .padding(.vertical, 3)
            .background(.black.opacity(0.6), in: Capsule())
            .padding(6)
            .accessibilityHidden(true)
    }
}

/// Opción del builder. Si `lockedTier` no es nil, muestra el candado y el plan que la desbloquea.
struct ChoiceChip: View {
    let title: String
    let isSelected: Bool
    var lockedTier: Tier?
    var fullWidth = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Text(title)
                    .font(Theme.body(.subheadline, weight: isSelected ? .bold : .medium))
                    .foregroundStyle(lockedTier == nil ? Theme.fg : Theme.muted)
                    .lineLimit(2)
                    .minimumScaleFactor(0.85)
                    .multilineTextAlignment(.leading)
                if fullWidth || lockedTier != nil { Spacer(minLength: 4) }
                if let lockedTier {
                    Label(planName(for: lockedTier), systemImage: "lock.fill")
                        .labelStyle(.titleAndIcon)
                        .font(Theme.body(.caption, weight: .medium))
                        .foregroundStyle(Theme.muted)
                        .fixedSize()
                } else if isSelected, fullWidth {
                    Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(Theme.coral)
                }
            }
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: fullWidth || lockedTier != nil ? .leading : .center)
            .background(isSelected ? Theme.surfaceRaised : Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.input)
                    .strokeBorder(isSelected ? Theme.coral : Theme.surfaceRaised, lineWidth: isSelected ? 1.5 : 1)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(lockAnnouncement(lockedTier))
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
        .sensoryFeedback(.selection, trigger: isSelected)
    }
}

/// "Bloqueado, disponible en el plan Elite" para VoiceOver.
func lockAnnouncement(_ tier: Tier?) -> String {
    guard let tier else { return "" }
    return "Bloqueado, disponible en el plan \(planName(for: tier))"
}

struct SellioToggle: View {
    let title: String
    @Binding var isOn: Bool

    var body: some View {
        Toggle(isOn: $isOn) {
            Text(title)
                .font(Theme.body(.body))
                .foregroundStyle(Theme.fg)
        }
        .tint(Theme.coral)
        .frame(minHeight: 44)
    }
}

extension Color {
    /// `#RGB`, `#RRGGBB` o `rgb(a)(r,g,b[,a])`, como los guarda la web. `nil` si no se entiende.
    init?(cssColor text: String) {
        let value = text.trimmingCharacters(in: .whitespaces).lowercased()
        if value.hasPrefix("rgb") {
            guard let open = value.firstIndex(of: "("), let close = value.lastIndex(of: ")") else { return nil }
            let parts = value[value.index(after: open)..<close].split(separator: ",").compactMap {
                Double($0.trimmingCharacters(in: .whitespaces))
            }
            guard parts.count >= 3 else { return nil }
            self.init(.sRGB, red: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, opacity: parts.count > 3 ? parts[3] : 1)
            return
        }
        var hex = value
        if hex.hasPrefix("#") { hex.removeFirst() }
        if hex.count == 3 { hex = hex.map { "\($0)\($0)" }.joined() }
        guard hex.count == 6, let number = UInt32(hex, radix: 16) else { return nil }
        self.init(hex: number)
    }

    /// `#RRGGBB` en mayúsculas (sin opacidad).
    var hexString: String? {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        guard UIColor(self).getRed(&r, green: &g, blue: &b, alpha: &a) else { return nil }
        func byte(_ v: CGFloat) -> Int { Int((min(max(v, 0), 1) * 255).rounded()) }
        return String(format: "#%02X%02X%02X", byte(r), byte(g), byte(b))
    }
}

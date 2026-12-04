import SwiftUI

/// Pasos del panel del builder (debajo de la vista previa).
enum BuilderStep: Hashable, CaseIterable {
    case basic, style, text, marks
}

/// Opción que el plan actual no permite: la vista muestra "Disponible en el plan …".
struct LockedChoice: Identifiable, Equatable {
    let label: String
    let tier: Tier
    var id: String { label }
}

/// Lo que necesitan los pasos para pintar opciones con candado.
struct BuilderContext {
    let catalog: Catalog
    let tier: Tier
    /// `true` si la tarjeta guardada ya usa esa opción (`key`, `id`): sigue disponible aunque sea de un plan más alto.
    let isStored: (String, String) -> Bool
    /// Se llama al tocar una opción bloqueada.
    let onLocked: (LockedChoice) -> Void

    func locked(_ required: Tier, key: String, id: String) -> Tier? {
        isLocked(required, current: tier, alreadyOnCard: isStored(key, id)) ? required : nil
    }

    /// Aplica la opción o avisa que está bloqueada. Lo que ya está elegido, o lo que la tarjeta guardada ya usa
    /// (p. ej. hecha con un plan más alto), se puede volver a elegir sin aviso: el servidor solo revisa lo que cambia.
    func choose(_ label: String, required: Tier, key: String, id: String, alreadySelected: Bool, apply: () -> Void) {
        if alreadySelected { return }
        if isLocked(required, current: tier, alreadyOnCard: isStored(key, id)) {
            onLocked(LockedChoice(label: label, tier: required))
        } else {
            apply()
        }
    }
}

// MARK: - Básico

struct BasicStep: View {
    @Binding var draft: BuilderDraft
    let errors: [BuilderDraft.Field: String]

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            SellioTextField(label: "Nombre de la tarjeta", text: nameBinding, error: errors[.name])
            StepGroup("Tipo de tarjeta") {
                HStack(spacing: 10) {
                    ChoiceChip(title: "Sellos", isSelected: draft.cardType == .stamps) { draft.cardType = .stamps }
                    ChoiceChip(title: "Puntos", isSelected: draft.cardType == .points) { draft.cardType = .points }
                }
            }
            SellioTextField(label: "Recompensa", text: $draft.rewardDescription, error: errors[.rewardDescription])
            SellioTextField(
                label: draft.cardType == .stamps ? "Sellos por visita" : "Puntos por visita",
                text: number(\.pointsPerCheckin), error: errors[.pointsPerCheckin], kind: .number
            )
            SellioTextField(
                label: draft.cardType == .stamps ? "Sellos para el premio" : "Puntos para el premio",
                text: number(\.pointsForReward), error: errors[.pointsForReward], kind: .number
            )
        }
    }

    /// En la web el nombre de la tarjeta y el que se pinta en ella son el mismo campo.
    private var nameBinding: Binding<String> {
        Binding(get: { draft.name }, set: { draft.name = $0; draft.cardName = $0 })
    }

    private func number(_ key: WritableKeyPath<BuilderDraft, Int>) -> Binding<String> {
        Binding(
            get: { draft[keyPath: key] == 0 ? "" : String(draft[keyPath: key]) },
            set: { draft[keyPath: key] = Int($0.filter(\.isNumber).prefix(6)) ?? 0 }
        )
    }
}

// MARK: - Estilo

struct StyleStep: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            StepGroup("Plantilla") {
                ChipGrid {
                    ForEach(context.catalog.templates, id: \.id) { template in
                        let selected = draft.template == template.id
                        ChoiceChip(title: template.name, isSelected: selected, lockedTier: context.locked(template.tier, key: "template", id: template.id)) {
                            context.choose(template.name, required: template.tier, key: "template", id: template.id, alreadySelected: selected) {
                                draft.template = template.id
                            }
                        }
                    }
                }
            }
            StepGroup("Color") {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 52), spacing: 12)], alignment: .leading, spacing: 12) {
                    ForEach(context.catalog.palettes, id: \.id) { palette in
                        PaletteSwatch(palette: palette, isSelected: draft.palette == palette.id) {
                            draft.palette = palette.id
                        }
                    }
                }
            }
            StepGroup("Estilo de fondo") {
                ChipGrid {
                    ForEach(context.catalog.gradientStyles, id: \.id) { style in
                        ChoiceChip(title: style.label, isSelected: draft.gradientStyle == style.id) {
                            draft.gradientStyle = style.id
                        }
                    }
                }
            }
            StepGroup("Efecto") {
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
}

// MARK: - Texto

struct TextStep: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            SellioTextField(label: "Nombre del negocio", text: $draft.businessName)
            StepGroup("Fuente") {
                VStack(spacing: 8) {
                    ForEach(context.catalog.fonts, id: \.id) { font in
                        let selected = draft.font == font.id
                        ChoiceChip(
                            title: font.name, isSelected: selected, lockedTier: context.locked(font.tier, key: "font", id: font.id),
                            fullWidth: true
                        ) {
                            context.choose(font.name, required: font.tier, key: "font", id: font.id, alreadySelected: selected) {
                                draft.font = font.id
                            }
                        }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 12) {
                SellioToggle(title: "Mostrar insignia", isOn: $draft.showBadge)
                if draft.showBadge {
                    SellioTextField(label: "Texto de la insignia", text: $draft.badgeText)
                }
                SellioToggle(title: "Mostrar número de miembro", isOn: $draft.showMemberNum)
            }
        }
    }
}

// MARK: - Sellos / Puntos

struct MarksStep: View {
    @Binding var draft: BuilderDraft
    let context: BuilderContext

    /// Igual que la web: los sellos usan ícono y forma; los puntos, un estilo de número.
    private static let pointsStyleIds: Set<String> = ["number", "bar", "stars"]

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            if draft.cardType == .stamps {
                StepGroup("Ícono del sello") {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 60), spacing: 10)], alignment: .leading, spacing: 10) {
                        // "custom" es un sello subido desde la web: aquí no se puede elegir.
                        ForEach(context.catalog.stampIcons.filter { $0.id != "custom" }, id: \.id) { icon in
                            let selected = draft.stampIcon == icon.id
                            StampIconTile(icon: icon, isSelected: selected, lockedTier: context.locked(icon.tier, key: "stampIcon", id: icon.id)) {
                                context.choose(icon.label, required: icon.tier, key: "stampIcon", id: icon.id, alreadySelected: selected) {
                                    draft.stampIcon = icon.id
                                }
                            }
                        }
                    }
                }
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
            } else {
                StepGroup("Cómo se ven los puntos") {
                    ChipGrid {
                        ForEach(context.catalog.pointsStyles.filter { Self.pointsStyleIds.contains($0.id) }, id: \.id) { style in
                            let selected = draft.pointsStyle == style.id
                            ChoiceChip(title: style.label, isSelected: selected, lockedTier: context.locked(style.tier, key: "pointsStyle", id: style.id)) {
                                context.choose(style.label, required: style.tier, key: "pointsStyle", id: style.id, alreadySelected: selected) {
                                    draft.pointsStyle = style.id
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Piezas

struct StepGroup<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(Theme.body(.subheadline, weight: .medium))
                .foregroundStyle(Theme.muted)
                .accessibilityAddTraits(.isHeader)
            content
        }
    }
}

private struct ChipGrid<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], alignment: .leading, spacing: 10) {
            content
        }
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
    }
}

/// "Bloqueado, disponible en el plan Elite" para VoiceOver.
func lockAnnouncement(_ tier: Tier?) -> String {
    guard let tier else { return "" }
    return "Bloqueado, disponible en el plan \(planName(for: tier))"
}

private struct PaletteSwatch: View {
    let palette: Catalog.Palette
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Circle()
                .fill(Color(hexString: palette.primary) ?? Theme.coral)
                .frame(width: 40, height: 40)
                .padding(4)
                .overlay(Circle().strokeBorder(isSelected ? Theme.fg : .clear, lineWidth: 2))
                .frame(width: 52, height: 52)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(palette.name)
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
    }
}

private struct StampIconTile: View {
    let icon: Catalog.StampIcon
    let isSelected: Bool
    let lockedTier: Tier?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: StampSymbols.symbol(for: icon.id))
                .font(.system(size: 22, weight: .semibold))
                .foregroundStyle(lockedTier == nil ? Theme.fg : Theme.muted)
                .frame(maxWidth: .infinity, minHeight: 56)
                .background(isSelected ? Theme.surfaceRaised : Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.input)
                        .strokeBorder(isSelected ? Theme.coral : Theme.surfaceRaised, lineWidth: isSelected ? 1.5 : 1)
                )
                .overlay(alignment: .topTrailing) {
                    if lockedTier != nil {
                        Image(systemName: "lock.fill")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(Theme.muted)
                            .padding(6)
                    }
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(icon.label)
        .accessibilityValue(lockAnnouncement(lockedTier))
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
    }
}

private struct SellioToggle: View {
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

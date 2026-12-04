import Foundation

/// Lo que el comercio está editando en el builder: los campos de la tarjeta y las claves del diseño que la app
/// sabe editar. El resto del diseño (modo libre, fuente o sello propios…) se queda como vino y nunca se envía:
/// el servidor hace un merge superficial con lo guardado.
struct BuilderDraft: Equatable {
    enum CardType: String, Equatable, CaseIterable {
        case stamps, points
    }

    /// Campos que se validan. El `rawValue` es el `field` que manda la API en los 422.
    enum Field: String, CaseIterable {
        case name, rewardDescription, pointsPerCheckin, pointsForReward
    }

    /// Claves del diseño que la app edita (y las únicas que manda en `design`).
    static let designKeys: Set<String> = [
        "cardType", "template", "palette", "gradientStyle", "font", "businessName", "cardName", "pointsStyle",
        "stampIcon", "stampShape", "showBadge", "badgeText", "showMemberNum", "specialEffect",
    ]

    // Tarjeta
    var name: String
    var rewardDescription: String
    var pointsPerCheckin: Int
    var pointsForReward: Int
    var maxMembers: Int?

    // Diseño (valores por defecto = DEFAULT_BUILDER de la web)
    var cardType: CardType
    var template: String
    var palette: String
    var gradientStyle: String
    var font: String
    var businessName: String
    var cardName: String
    var pointsStyle: String
    var stampIcon: String
    var stampShape: String
    var showBadge: Bool
    var badgeText: String
    var showMemberNum: Bool
    var specialEffect: String

    /// Descripción de la tarjeta: la app no la edita, pero el PATCH la reemplaza, así que se reenvía igual.
    private let description: String?
    /// Diseño tal como llegó del servidor. Sirve para la vista previa (que sí pinta el modo libre).
    private let storedDesign: [String: JSONValue]

    init(card: Card?) {
        let design = card?.design.objectValue ?? [:]
        func string(_ key: String, _ fallback: String) -> String { design[key]?.stringValue ?? fallback }
        func bool(_ key: String, _ fallback: Bool) -> Bool { design[key]?.boolValue ?? fallback }

        name = card?.name ?? ""
        rewardDescription = card?.rewardDescription ?? ""
        pointsPerCheckin = card?.pointsPerCheckin ?? 1
        pointsForReward = card?.pointsForReward ?? 10
        maxMembers = card?.maxMembers
        description = card?.description
        storedDesign = design

        cardType = CardType(rawValue: string("cardType", "")) ?? .stamps
        template = string("template", "classic")
        palette = string("palette", "coral")
        gradientStyle = string("gradientStyle", "diagonal")
        font = string("font", "syne")
        businessName = string("businessName", "Tu Negocio")
        cardName = string("cardName", card?.name ?? "Tarjeta de Fidelidad")
        pointsStyle = string("pointsStyle", "number")
        stampIcon = string("stampIcon", "check")
        stampShape = string("stampShape", "square")
        showBadge = bool("showBadge", false)
        badgeText = string("badgeText", "Gold Member")
        showMemberNum = bool("showMemberNum", false)
        specialEffect = string("specialEffect", "none")
    }

    /// La tarjeta usa el modo libre de la web: la app no lo puede editar (ni lo toca).
    var isFreeLayout: Bool { storedDesign["freeLayout"]?.boolValue == true }

    /// Valores por defecto de la web que no son del plan gratis (el resto de defaults sí lo son; ver `design-gate.ts`).
    private static let gatedDefaults: [String: String] = ["stampShape": "square"]

    /// Solo las claves que edita la app. Una opción con candado que la tarjeta no tenía guardada y que nadie tocó
    /// (p. ej. la forma "cuadrado", de Basic, en una tarjeta nueva del plan gratis) no se manda: el servidor la
    /// tomaría como un cambio y la rechazaría, y la web pinta el mismo valor por defecto si falta.
    func designPatch() -> [String: JSONValue] {
        var patch = fullDesign()
        for (key, fallback) in Self.gatedDefaults where storedDesign[key] == nil && patch[key] == .string(fallback) {
            patch[key] = nil
        }
        return patch
    }

    private func fullDesign() -> [String: JSONValue] {
        [
            "cardType": .string(cardType.rawValue),
            "template": .string(template),
            "palette": .string(palette),
            "gradientStyle": .string(gradientStyle),
            "font": .string(font),
            "businessName": .string(businessName),
            "cardName": .string(cardName),
            "pointsStyle": .string(pointsStyle),
            "stampIcon": .string(stampIcon),
            "stampShape": .string(stampShape),
            "showBadge": .bool(showBadge),
            "badgeText": .string(badgeText),
            "showMemberNum": .bool(showMemberNum),
            "specialEffect": .string(specialEffect),
        ]
    }

    /// Diseño completo para la vista previa web: lo guardado + lo editado + la meta (el reverso pinta los sellos).
    func previewDesign() -> [String: JSONValue] {
        var design = storedDesign.merging(fullDesign()) { _, new in new }
        design["pointsForReward"] = .number(Double(pointsForReward))
        return design
    }

    /// Color que la web usa como `primaryColor`: con la paleta Coral es el del comercio (como el builder web);
    /// con otra paleta, el de esa paleta.
    func previewPrimaryColor(palettes: [Catalog.Palette]) -> String {
        let stored = storedDesign["primaryColor"]?.stringValue
        if palette == "coral", let stored { return stored }
        if let match = palettes.first(where: { $0.id == palette }) { return match.primary }
        return stored ?? Self.coralHex
    }

    /// Color dominante de la tarjeta (miniatura y placeholder): respeta el color propio que se haya puesto en la web.
    func displayPrimaryColor(palettes: [Catalog.Palette]) -> String {
        if let custom = storedDesign["customPrimary"]?.stringValue { return custom }
        if let gradient = storedDesign["customGradient"]?["primary"]?.stringValue { return gradient }
        return previewPrimaryColor(palettes: palettes)
    }

    static let coralHex = "#E8341A"

    /// Mismos mensajes que `cardInputSchema` (apps/web/src/lib/cards/card-service.ts).
    func validationErrors() -> [Field: String] {
        var errors: [Field: String] = [:]
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedName.isEmpty {
            errors[.name] = "El nombre es obligatorio"
        } else if trimmedName.count > 60 {
            errors[.name] = "Máximo 60 caracteres"
        }
        if pointsPerCheckin < 1 { errors[.pointsPerCheckin] = "Mínimo 1 punto por visita" }
        if pointsForReward < 1 { errors[.pointsForReward] = "Mínimo 1 punto para recompensa" }
        if rewardDescription.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            errors[.rewardDescription] = "La descripción de la recompensa es obligatoria"
        }
        return errors
    }

    /// Cuerpo de `POST /cards` o `PATCH /cards/{id}`.
    func input() -> CardInput {
        CardInput(
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            description: description,
            pointsPerCheckin: pointsPerCheckin,
            pointsForReward: pointsForReward,
            rewardDescription: rewardDescription.trimmingCharacters(in: .whitespacesAndNewlines),
            maxMembers: maxMembers,
            design: .object(designPatch())
        )
    }
}

// MARK: - Opciones con plan

extension BuilderDraft {
    /// `true` si la tarjeta guardada ya usa esta opción (el servidor la acepta aunque sea de un plan más alto).
    func isStoredOption(key: String, id: String) -> Bool { storedDesign[key]?.stringValue == id }

    /// La opción cambiada del plan más alto: es la que el servidor rechaza con `locked_option`.
    /// `nil` si no cambió ninguna opción con plan (o no hay catálogo para saberlo).
    func lockedChange(in catalog: Catalog) -> LockedChoice? {
        var options: [(key: String, value: String, label: String, tier: Tier)] = []
        options += catalog.templates.map { ("template", $0.id, $0.name, $0.tier) }
        options += catalog.fonts.map { ("font", $0.id, $0.name, $0.tier) }
        options += catalog.stampIcons.map { ("stampIcon", $0.id, $0.label, $0.tier) }
        options += catalog.stampShapes.map { ("stampShape", $0.id, $0.label, $0.tier) }
        options += catalog.pointsStyles.map { ("pointsStyle", $0.id, $0.label, $0.tier) }
        let current = designPatch()
        let changed = options.filter { option in
            option.tier != .free
                && current[option.key] == .string(option.value)
                && !isStoredOption(key: option.key, id: option.value)
        }
        func rank(_ tier: Tier) -> Int { [.basic: 1, .elite: 2, .enterprise: 3][tier] ?? 4 }
        return changed.max { rank($0.tier) < rank($1.tier) }.map { LockedChoice(label: $0.label, tier: $0.tier) }
    }
}

// MARK: - Planes

/// Mismo orden que `TIER_ORDER` de la web (free < basic < elite < enterprise). Lo gratis nunca se bloquea;
/// cualquier otro caso con un plan desconocido se bloquea por seguridad (el servidor decide igual).
func isLocked(_ requiredTier: Tier, current: Tier) -> Bool {
    func rank(_ tier: Tier) -> Int? {
        switch tier {
        case .free: 0
        case .basic: 1
        case .elite: 2
        case .enterprise: 3
        case .unknown: nil
        }
    }
    if requiredTier == .free { return false }
    guard let required = rank(requiredTier), let have = rank(current) else { return true }
    return have < required
}

/// Lo que la tarjeta ya usa nunca se bloquea: el servidor solo revisa las opciones que cambian.
func isLocked(_ requiredTier: Tier, current: Tier, alreadyOnCard: Bool) -> Bool {
    alreadyOnCard ? false : isLocked(requiredTier, current: current)
}

/// Nombre del plan para el usuario (igual que `planNameForTier` de la web).
func planName(for tier: Tier) -> String {
    switch tier {
    case .free: "Gratuito"
    case .basic: "Basic"
    case .elite, .unknown: "Elite"
    case .enterprise: "Enterprise"
    }
}

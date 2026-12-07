import Foundation

/// Lo que el comercio está editando en el builder: los campos de la tarjeta y las claves del diseño que la app
/// sabe editar (las mismas del builder web). Lo demás del diseño se queda como vino y nunca se envía: el servidor
/// hace un merge superficial con lo guardado (y borra las claves que llegan en `null`).
struct BuilderDraft: Equatable {
    enum CardType: String, Equatable, CaseIterable {
        case stamps, points
    }

    /// Campos que se validan. El `rawValue` es el `field` que manda la API en los 422.
    enum Field: String, CaseIterable {
        case name, businessName, rewardDescription, pointsPerCheckin, pointsForReward, description, maxMembers
    }

    /// Límites de la web (`card-form.tsx`). El servidor acepta nombres de hasta 60, pero la tarjeta muestra 25.
    enum Limits {
        static let name = 25
        static let businessName = 30
        static let description = 200
        static let stamps = 2...20
        static let points = 1...9999
        /// Lo que muestra Wallet. `/catalog.badgeMaxLength` manda si viene.
        static let badge = 24
    }

    /// Las 6 piezas que se prenden o apagan en la plantilla Personalizada (`/catalog.customElements`).
    static let customElementKeys: [String] = [
        "customElemBiz", "customElemCardName", "customElemPoints", "customElemMember", "customElemQr", "customElemLogo",
    ]

    /// Claves del diseño que la app edita (y las únicas que manda en `design`). `font` ya no: la tarjeta usa la
    /// letra del sistema, igual que la web desde que se ve como en Wallet.
    static let designKeys: Set<String> = Set([
        "cardType", "template", "palette", "gradientStyle", "businessName", "cardName", "pattern", "pointsStyle",
        "stampIcon", "stampShape", "showBadge", "badgeText", "showMemberNum", "qrStyle", "specialEffect",
        "customLayout", "customPrimary", "customGradDark", "customGradient", "customStampUrl",
        "freeLayout", "freeElems", "freeElemsBack",
    ] + customElementKeys)

    /// Mismo texto que el `DEFAULT_DESIGN` de la web (`/catalog.defaults.badgeText`).
    static let defaultBadge = "Cliente VIP"

    // Tarjeta
    var name: String
    var description: String
    var rewardDescription: String
    var pointsPerCheckin: Int
    var pointsForReward: Int
    var maxMembers: Int?

    // Diseño (por defecto = DEFAULT_DESIGN de la web)
    /// Solo se cambia en una tarjeta nueva (`setCardType`): el servidor rechaza el cambio después de crearla.
    private(set) var cardType: CardType
    var template: String
    var palette: String
    var gradientStyle: String
    var businessName: String
    var cardName: String
    var pattern: String
    var pointsStyle: String
    var stampIcon: String
    var stampShape: String
    var showBadge: Bool
    var badgeText: String
    var showMemberNum: Bool
    var qrStyle: String
    var specialEffect: String
    var customLayout: String
    var customElements: [String: Bool]
    /// Color propio (combinación de degradado). `nil` = sin color propio.
    private(set) var customPrimary: String?
    private(set) var customGradDark: String?
    private(set) var customGradient: JSONValue?
    var customStampUrl: String?
    var freeLayout: Bool
    var freeElems: [FreeElem]
    var freeElemsBack: [FreeElem]

    /// `nil` = tarjeta nueva.
    let cardId: String?
    /// Clientes con la tarjeta: con alguno, el número de sellos o puntos del premio ya no se puede cambiar.
    let activeMembers: Int
    /// Diseño tal como llegó del servidor: base de la vista previa y de lo que se puede omitir al guardar.
    private let storedDesign: [String: JSONValue]

    init(card: Card?) {
        name = card?.name ?? ""
        description = card?.description ?? ""
        rewardDescription = card?.rewardDescription ?? ""
        pointsPerCheckin = card?.pointsPerCheckin ?? 1
        pointsForReward = card?.pointsForReward ?? 10
        maxMembers = card?.maxMembers
        cardId = card?.id
        activeMembers = card?.activeMembers ?? 0
        let design = card?.design.objectValue ?? [:]
        storedDesign = design

        let type = CardType(rawValue: design["cardType"]?.stringValue ?? "") ?? .stamps
        cardType = type
        template = "classic"
        palette = "coral"
        gradientStyle = "diagonal"
        businessName = "Tu Negocio"
        cardName = card?.name ?? "Tarjeta de Fidelidad"
        pattern = "none"
        // Lo mismo que `designDefault` de la web: las de sellos usan `stamps` (y así se guardan las nuevas,
        // como en el asistente web); las de puntos, `number`.
        pointsStyle = type == .stamps ? "stamps" : "number"
        stampIcon = "check"
        stampShape = "square"
        showBadge = false
        badgeText = Self.defaultBadge
        showMemberNum = false
        qrStyle = "simple"
        specialEffect = "none"
        customLayout = "stack"
        customElements = Dictionary(uniqueKeysWithValues: Self.customElementKeys.map { ($0, true) })
        freeLayout = false
        freeElems = []
        freeElemsBack = []
        apply(design)
    }

    var isNew: Bool { cardId == nil }

    /// El número de sellos o puntos del premio queda fijo cuando la tarjeta tiene clientes (regla del servidor).
    var isRewardCountLocked: Bool { activeMembers > 0 }

    /// Tipo de tarjeta. Solo cambia en una tarjeta nueva; ajusta lo que depende del tipo como el asistente web.
    mutating func setCardType(_ type: CardType) {
        guard isNew, type != cardType else { return }
        cardType = type
        pointsStyle = type == .stamps ? "stamps" : "number"
        if type == .stamps {
            pointsPerCheckin = 1
            pointsForReward = min(max(pointsForReward, Limits.stamps.lowerBound), Limits.stamps.upperBound)
        }
    }

    /// Copia al borrador las claves que la app conoce (tarjeta guardada o plantilla de negocio).
    /// El tipo no se toca aquí: lo decide `init` o `setCardType`.
    mutating func apply(_ design: [String: JSONValue]) {
        func string(_ key: String, into value: inout String) { if let v = design[key]?.stringValue { value = v } }
        func bool(_ key: String, into value: inout Bool) { if let v = design[key]?.boolValue { value = v } }
        string("template", into: &template)
        string("palette", into: &palette)
        string("gradientStyle", into: &gradientStyle)
        string("businessName", into: &businessName)
        string("cardName", into: &cardName)
        string("pattern", into: &pattern)
        string("pointsStyle", into: &pointsStyle)
        string("stampIcon", into: &stampIcon)
        string("stampShape", into: &stampShape)
        bool("showBadge", into: &showBadge)
        string("badgeText", into: &badgeText)
        bool("showMemberNum", into: &showMemberNum)
        string("qrStyle", into: &qrStyle)
        string("specialEffect", into: &specialEffect)
        string("customLayout", into: &customLayout)
        for key in Self.customElementKeys {
            if let v = design[key]?.boolValue { customElements[key] = v }
        }
        if let v = design["customPrimary"]?.stringValue { customPrimary = v }
        if let v = design["customGradDark"]?.stringValue { customGradDark = v }
        if let v = design["customGradient"], v.objectValue != nil { customGradient = v }
        if let v = design["customStampUrl"]?.stringValue { customStampUrl = v }
        bool("freeLayout", into: &freeLayout)
        if case .array(let items) = design["freeElems"] { freeElems = items.compactMap(FreeElem.init) }
        if case .array(let items) = design["freeElemsBack"] { freeElemsBack = items.compactMap(FreeElem.init) }
    }

    /// Plantilla de negocio: aplica su diseño, salvo los nombres (el negocio y la tarjeta son los del comercio).
    mutating func apply(preset: Catalog.BusinessPreset) {
        var design = preset.design
        design["businessName"] = nil
        design["cardName"] = nil
        apply(design)
    }

    // MARK: Colores

    /// `true` si la tarjeta tiene un color propio (combinación o selectores).
    var hasCustomColor: Bool { customPrimary != nil || customGradDark != nil || customGradient != nil }

    /// Combinación de degradado (igual que `gradientComboDesign` de la web): inicio oscuro → final.
    mutating func setGradient(start: String, end: String) {
        let a = start.uppercased(), b = end.uppercased()
        customPrimary = b
        customGradDark = a
        customGradient = .object([
            "id": "custom", "primary": .string(b),
            "bg": .string("linear-gradient(135deg,\(a) 0%,\(a)CC 50%,\(b) 100%)"), "name": "Custom",
        ])
    }

    /// "Quitar": vuelve al color del negocio. Al guardar manda `null` para que el servidor borre las claves.
    mutating func clearCustomColor() {
        customPrimary = nil
        customGradDark = nil
        customGradient = nil
    }

    /// Inicio del degradado que muestran los selectores (el de la web cuando no hay color propio).
    var gradientStart: String { customGradDark ?? "#0D0B09" }

    func gradientEnd(merchantColor: String) -> String {
        customPrimary ?? customGradient?["primary"]?.stringValue ?? previewPrimaryColor(merchantColor: merchantColor)
    }

    // MARK: Modo libre

    /// Prende o apaga el modo libre. Al prenderlo sin elementos, arranca con los de la web.
    mutating func setFreeLayout(_ on: Bool, primaryColor: String) {
        freeLayout = on
        if on, freeElems.isEmpty { freeElems = FreeElem.defaultFront(primary: primaryColor) }
    }

    /// Cambia un elemento del modo libre (sin tocar su posición). Si la lista estaba vacía arranca con la de la
    /// web, como hace el builder web al editarla.
    mutating func updateFreeElem(back: Bool, id: String, primaryColor: String, _ change: (inout FreeElem) -> Void) {
        var list = freeElemsShown(back: back, primaryColor: primaryColor)
        if let index = list.firstIndex(where: { $0.id == id }) { change(&list[index]) }
        if back { freeElemsBack = list } else { freeElems = list }
    }

    /// Elementos que muestra la lista del modo libre (los de la web si todavía no hay).
    func freeElemsShown(back: Bool, primaryColor: String) -> [FreeElem] {
        let list = back ? freeElemsBack : freeElems
        if !list.isEmpty { return list }
        return back ? FreeElem.defaultBack(primary: primaryColor) : FreeElem.defaultFront(primary: primaryColor)
    }

    // MARK: Diseño a enviar

    /// Opciones con plan, sacadas del catálogo (las listas que traen `tier`).
    static func gatedOptions(in catalog: Catalog) -> [(key: String, id: String, label: String, tier: Tier)] {
        var options: [(key: String, id: String, label: String, tier: Tier)] = []
        options += catalog.templates.map { ("template", $0.id, $0.name, $0.tier) }
        options += catalog.stampIcons.map { ("stampIcon", $0.id, $0.label, $0.tier) }
        options += catalog.stampShapes.map { ("stampShape", $0.id, $0.label, $0.tier) }
        options += catalog.pointsStyles.map { ("pointsStyle", $0.id, $0.label, $0.tier) }
        options += (catalog.patterns ?? []).map { ("pattern", $0.id, $0.label, $0.tier) }
        return options
    }

    /// Lo que se manda en `design`. Una opción con plan que la tarjeta no tenía guardada, que vale lo mismo que
    /// `/catalog.defaults` y que no es gratis (hoy: la forma "cuadrado", de Basic) no se manda: la web pinta ese
    /// mismo valor cuando falta, y así una tarjeta nunca "cambia" una opción con plan que nadie tocó.
    func designPatch(catalog: Catalog?) -> [String: JSONValue] {
        var patch = fullDesign()
        if let catalog, let defaults = catalog.defaults {
            for option in Self.gatedOptions(in: catalog) where option.tier != .free {
                if storedDesign[option.key] == nil, patch[option.key] == .string(option.id),
                   defaults[option.key] == .string(option.id) {
                    patch[option.key] = nil
                }
            }
        }
        // Un color quitado se borra en el servidor con `null`; si la tarjeta nunca lo tuvo, no se manda.
        for key in ["customPrimary", "customGradDark", "customGradient"] where patch[key] == nil {
            if let stored = storedDesign[key], stored != .null { patch[key] = .null }
        }
        return patch
    }

    private func fullDesign() -> [String: JSONValue] {
        var design: [String: JSONValue] = [
            "cardType": .string(cardType.rawValue),
            "template": .string(template),
            "palette": .string(palette),
            "gradientStyle": .string(gradientStyle),
            "businessName": .string(businessName),
            "cardName": .string(cardName),
            "pattern": .string(pattern),
            "pointsStyle": .string(pointsStyle),
            "stampIcon": .string(stampIcon),
            "stampShape": .string(stampShape),
            "showBadge": .bool(showBadge),
            "badgeText": .string(badgeText),
            "showMemberNum": .bool(showMemberNum),
            "qrStyle": .string(qrStyle),
            "specialEffect": .string(specialEffect),
            "customLayout": .string(customLayout),
            "freeLayout": .bool(freeLayout),
        ]
        for (key, value) in customElements { design[key] = .bool(value) }
        if let customPrimary { design["customPrimary"] = .string(customPrimary) }
        if let customGradDark { design["customGradDark"] = .string(customGradDark) }
        if let customGradient { design["customGradient"] = customGradient }
        if let customStampUrl { design["customStampUrl"] = .string(customStampUrl) }
        if !freeElems.isEmpty { design["freeElems"] = .array(freeElems.map(\.json)) }
        if !freeElemsBack.isEmpty { design["freeElemsBack"] = .array(freeElemsBack.map(\.json)) }
        return design
    }

    /// Diseño completo para la vista previa web: lo guardado + lo editado + la meta (el reverso pinta los sellos).
    func previewDesign() -> [String: JSONValue] {
        var design = storedDesign.merging(fullDesign()) { _, new in new }
        if customPrimary == nil { design["customPrimary"] = nil }
        if customGradDark == nil { design["customGradDark"] = nil }
        if customGradient == nil { design["customGradient"] = nil }
        design["font"] = nil
        design["pointsForReward"] = .number(Double(pointsForReward))
        return design
    }

    /// `primaryColor` de la vista previa: el que el servidor guardó en la tarjeta o, si no hay, el del negocio
    /// (`/me.org.primaryColor`). Nunca el coral del catálogo: así se ve igual que en la web.
    func previewPrimaryColor(merchantColor: String) -> String {
        storedDesign["primaryColor"]?.stringValue ?? merchantColor
    }

    /// Color dominante de la tarjeta (placeholder de la vista previa): el propio si lo hay, si no el del negocio.
    func displayPrimaryColor(merchantColor: String) -> String {
        if let customPrimary { return customPrimary }
        if let primary = customGradient?["primary"]?.stringValue { return primary }
        return previewPrimaryColor(merchantColor: merchantColor)
    }

    // MARK: Validación

    /// Mismos límites y mensajes que la web (`card-form.tsx` y `cardInputSchema`).
    func validationErrors() -> [Field: String] {
        var errors: [Field: String] = [:]
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedName.isEmpty {
            errors[.name] = "El nombre es obligatorio"
        } else if trimmedName.count > Limits.name {
            errors[.name] = "Máximo \(Limits.name) caracteres"
        }
        if businessName.count > Limits.businessName { errors[.businessName] = "Máximo \(Limits.businessName) caracteres" }
        if description.count > Limits.description { errors[.description] = "Máximo \(Limits.description) caracteres" }
        if rewardDescription.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            errors[.rewardDescription] = "La descripción de la recompensa es obligatoria"
        }
        switch cardType {
        case .stamps:
            if !Limits.stamps.contains(pointsForReward) {
                errors[.pointsForReward] = "Entre \(Limits.stamps.lowerBound) y \(Limits.stamps.upperBound) sellos"
            }
        case .points:
            if pointsPerCheckin < 1 {
                errors[.pointsPerCheckin] = "Mínimo 1 punto por visita"
            } else if pointsPerCheckin > Limits.points.upperBound {
                errors[.pointsPerCheckin] = "Máximo \(Limits.points.upperBound) puntos"
            }
            if pointsForReward < 1 {
                errors[.pointsForReward] = "Mínimo 1 punto para recompensa"
            } else if pointsForReward > Limits.points.upperBound {
                errors[.pointsForReward] = "Máximo \(Limits.points.upperBound) puntos"
            }
        }
        if let maxMembers, maxMembers < 1 { errors[.maxMembers] = "Mínimo 1 cliente" }
        return errors
    }

    /// Cuerpo de `POST /cards` o `PATCH /cards/{id}`. En tarjetas de sellos cada visita suma 1 (la web lo fija).
    func input(catalog: Catalog?) -> CardInput {
        let trimmedDescription = description.trimmingCharacters(in: .whitespacesAndNewlines)
        return CardInput(
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            description: trimmedDescription.isEmpty ? nil : trimmedDescription,
            pointsPerCheckin: cardType == .stamps ? 1 : pointsPerCheckin,
            pointsForReward: pointsForReward,
            rewardDescription: rewardDescription.trimmingCharacters(in: .whitespacesAndNewlines),
            maxMembers: maxMembers,
            design: .object(designPatch(catalog: catalog))
        )
    }

    /// La web pide confirmar el número de sellos antes de fijarlo (tarjeta nueva, o uno que cambió sin clientes).
    func needsStampCountConfirmation(comparedTo initial: BuilderDraft) -> Bool {
        cardType == .stamps && !isRewardCountLocked && (isNew || pointsForReward != initial.pointsForReward)
    }
}

// MARK: - Modo libre

/// Un elemento del modo libre de la web (`FreeLayoutElem`). La app edita visible, tamaño y color; la posición
/// (`x`, `y`) y lo demás se conservan tal cual.
struct FreeElem: Equatable, Identifiable {
    private(set) var json: JSONValue

    init?(_ json: JSONValue) {
        guard json["id"]?.stringValue != nil else { return nil }
        self.json = json
    }

    var id: String { json["id"]?.stringValue ?? "" }

    var visible: Bool {
        get { json["visible"]?.boolValue ?? true }
        set { set("visible", .bool(newValue)) }
    }

    var fontSize: Double {
        get { if case .number(let v) = json["fontSize"] { v } else { 12 } }
        set { set("fontSize", .number(newValue.rounded())) }
    }

    var color: String {
        get { json["color"]?.stringValue ?? "#FFFFFF" }
        set { set("color", .string(newValue)) }
    }

    private mutating func set(_ key: String, _ value: JSONValue) {
        guard case .object(var object) = json else { return }
        object[key] = value
        json = .object(object)
    }

    private static func make(_ id: String, _ x: Double, _ y: Double, _ size: Double, _ color: String, _ weight: Double) -> FreeElem {
        FreeElem(.object([
            "id": .string(id), "x": .number(x), "y": .number(y), "visible": true,
            "fontSize": .number(size), "color": .string(color), "fontWeight": .number(weight),
        ]))!
    }

    /// `defaultFreeElems` de la web (posiciones en la tarjeta de 380×230).
    static func defaultFront(primary: String) -> [FreeElem] {
        [
            make("biz", 22, 22, 15, primary, 800),
            make("cardname", 22, 42, 9, "rgba(255,255,255,0.35)", 400),
            make("logo", 326, 20, 32, primary, 800),
            make("points", 22, 105, 52, "#fff", 900),
            make("member", 22, 182, 12, "rgba(255,255,255,0.65)", 500),
            make("qr", 316, 174, 42, "rgba(255,255,255,0.55)", 400),
        ]
    }

    /// `defaultFreeElemsBack` de la web.
    static func defaultBack(primary: String) -> [FreeElem] {
        [
            make("biz", 18, 14, 10, primary, 800),
            make("points", 18, 50, 44, primary, 900),
        ]
    }
}

// MARK: - Opciones con plan

extension BuilderDraft {
    /// `true` si el servidor ve esta opción como "sin cambio": la tarjeta guardada ya la usa (aunque sea de un plan
    /// más alto) o no trae la clave y la opción es el valor por defecto (`/catalog.defaults`; el estilo de puntos por
    /// defecto depende del tipo, como `designDefault` de la web).
    func isStoredOption(key: String, id: String, catalog: Catalog? = nil) -> Bool {
        if let stored = storedDesign[key]?.stringValue { return stored == id }
        return id == serverDefault(key, catalog: catalog)
    }

    private func serverDefault(_ key: String, catalog: Catalog?) -> String? {
        if key == "pointsStyle" { return cardType == .stamps ? "stamps" : "number" }
        return catalog?.defaults?[key]?.stringValue
    }

    /// La opción cambiada del plan más alto: es la que el servidor rechaza con `locked_option`.
    /// `nil` si no cambió ninguna opción con plan.
    func lockedChange(in catalog: Catalog) -> LockedChoice? {
        let current = designPatch(catalog: catalog)
        let changed = Self.gatedOptions(in: catalog).filter { option in
            option.tier != .free
                && current[option.key] == .string(option.id)
                && !isStoredOption(key: option.key, id: option.id, catalog: catalog)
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

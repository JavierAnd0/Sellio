import Foundation

// Modelos de `/api/mobile/v1`. Fuente de verdad: docs/api/mobile-v1 (README + fixtures).
// Los enums que el servidor puede ampliar tienen `unknown` para no romper la app con valores nuevos.

// MARK: - Enums

enum Plan: String, Codable, Equatable, Sendable {
    case free, basic, elite, enterprise, unknown

    init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// Nivel de funciones (`/me.tier` y el catálogo). Enterprise se comporta como Elite en el servidor.
enum Tier: String, Codable, Equatable, Sendable {
    case free, basic, elite, enterprise, unknown

    init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

enum Role: String, Codable, Equatable, Sendable {
    case owner, admin, cashier, unknown

    init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

enum BillingProvider: String, Codable, Equatable, Sendable {
    case wompi, apple, unknown

    init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

enum BillingStatus: String, Codable, Equatable, Sendable {
    case trialing, active
    case pastDue = "past_due"
    case canceled, incomplete, unknown

    init(from decoder: Decoder) throws {
        self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .unknown
    }
}

/// Dónde se administra el cobro del plan: la web (Wompi) o App Store. `nil` si nadie lo cobra.
enum ManagedIn: String, Codable, Equatable, Sendable {
    case web
    case appStore = "app_store"
}

// MARK: - /me

struct Me: Codable, Equatable, Sendable {
    struct User: Codable, Equatable, Sendable {
        let id: String
        let email: String
        let fullName: String?
    }

    struct Org: Codable, Equatable, Sendable {
        let id: String
        let name: String
        let slug: String
        let primaryColor: String
        /// Logo del negocio (el mismo del pase de Wallet). Opcional: servidores anteriores no lo mandan.
        var logoUrl: String? = nil
    }

    let user: User
    let org: Org
    let role: Role
    let plan: Plan
    let tier: Tier
    let trialDaysLeft: Int?
    /// La prueba de Elite terminó y el plan es free. Ya no bloquea nada: el negocio sigue en el plan Gratis.
    let trialExpired: Bool
    let billing: BillingSummary
    /// Límites del plan. Opcional: servidores anteriores no lo mandan.
    var limits: PlanLimits? = nil
    /// Tarjetas y clientes registrados del negocio. Opcional por la misma razón.
    var usage: PlanUsage? = nil
}

/// `nil` = sin límite.
struct PlanLimits: Codable, Equatable, Sendable {
    let cards: Int?
    let customers: Int?
}

struct PlanUsage: Codable, Equatable, Sendable {
    let cards: Int
    let customers: Int
}

struct BillingSummary: Codable, Equatable, Sendable {
    let provider: BillingProvider?
    let status: BillingStatus?
    let currentPeriodEnd: Date?
    let managedIn: ManagedIn?
    /// Renovación automática apagada: el plan sigue hasta `currentPeriodEnd` y no se renueva.
    /// Opcional para tolerar servidores anteriores que no lo mandan.
    var cancelAtPeriodEnd: Bool? = nil
}

// MARK: - Registro

struct RegisterInput: Encodable, Equatable, Sendable {
    let email: String
    let password: String
    let fullName: String
    let businessName: String?
}

struct RegisterResponse: Decodable, Equatable, Sendable {
    let needsVerification: Bool
    let email: String
}

// MARK: - Tarjetas

struct Card: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String
    let description: String?
    let pointsPerCheckin: Int
    let pointsForReward: Int
    let rewardDescription: String
    let maxMembers: Int?
    /// `var`: al eliminar una tarjeta con clientes el servidor solo la desactiva y la lista la marca inactiva.
    var active: Bool
    /// JSON libre: incluye claves de la web (modo libre, fuente propia…) que la app debe conservar.
    let design: JSONValue
    let activeMembers: Int
    let publicUrl: URL
    /// Suma de puntos (o sellos) de los clientes y movimientos registrados. Opcionales: servidores anteriores no los mandan.
    var totalPoints: Int? = nil
    var totalScans: Int? = nil
}

struct CardList: Decodable, Equatable, Sendable {
    let cards: [Card]
}

/// Cuerpo de `POST /cards` y `PATCH /cards/{id}`. `description` y `maxMembers` se envían siempre (`null` si no hay).
struct CardInput: Encodable, Equatable, Sendable {
    var name: String
    var description: String?
    var pointsPerCheckin: Int
    var pointsForReward: Int
    var rewardDescription: String
    var maxMembers: Int?
    var design: JSONValue?

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(description, forKey: .description)
        try c.encode(pointsPerCheckin, forKey: .pointsPerCheckin)
        try c.encode(pointsForReward, forKey: .pointsForReward)
        try c.encode(rewardDescription, forKey: .rewardDescription)
        try c.encode(maxMembers, forKey: .maxMembers)
        try c.encodeIfPresent(design, forKey: .design)
    }

    private enum CodingKeys: String, CodingKey {
        case name, description, pointsPerCheckin, pointsForReward, rewardDescription, maxMembers, design
    }
}

// MARK: - Catálogo del builder

/// `GET /catalog`: todas las opciones del builder, las mismas de la web (`builder-catalog.ts`).
/// Todo lo que se agregó después del primer catálogo es opcional para tolerar servidores anteriores.
struct Catalog: Decodable, Equatable, Sendable {
    struct Template: Decodable, Equatable, Sendable { let id: String; let name: String; let tier: Tier }
    /// Obsoleto: la tarjeta usa la letra del sistema. Se decodifica solo para no romper con servidores que lo manden.
    struct Font: Decodable, Equatable, Sendable {
        let id: String; let display: String; let body: String; let name: String; let tier: Tier
    }
    struct Palette: Decodable, Equatable, Sendable {
        let id: String; let primary: String; let dark: String; let bg: String; let name: String
    }
    struct Option: Decodable, Equatable, Sendable { let id: String; let label: String }
    struct TieredOption: Decodable, Equatable, Sendable { let id: String; let label: String; let tier: Tier }
    struct StampIcon: Decodable, Equatable, Sendable {
        let id: String
        let label: String
        let tier: Tier
        let category: String
        /// Palabras para buscar (en inglés, como lucide).
        var keywords: String? = nil
        /// Trazos de lucide (24×24, trazo 2). Vacío para `custom` y en servidores anteriores.
        var nodes: [IconNode]? = nil
    }
    struct GradientCombo: Decodable, Equatable, Sendable { let id: String; let name: String; let start: String; let end: String }
    struct CustomElement: Decodable, Equatable, Sendable { let key: String; let label: String }
    struct FreeElement: Decodable, Equatable, Sendable {
        let id: String
        let label: String
        var stampsLabel: String? = nil
        /// `nil` = sin control de tamaño.
        let minSize: Int?
        let maxSize: Int?
        let colorEditable: Bool
    }
    struct FreeElements: Decodable, Equatable, Sendable { let front: [FreeElement]; let back: [FreeElement] }
    struct BusinessPreset: Decodable, Equatable, Sendable, Identifiable {
        let id: String
        let name: String
        let description: String
        /// Nombre del ícono de lucide (también está en `stampIcons` casi siempre).
        let icon: String
        let cardType: String
        let tier: Tier
        let design: [String: JSONValue]
    }

    let templates: [Template]
    var fonts: [Font]? = nil
    let palettes: [Palette]
    let gradientStyles: [Option]
    let pointsStyles: [TieredOption]
    let stampShapes: [TieredOption]
    let specialEffects: [Option]
    let stampIcons: [StampIcon]
    var patterns: [TieredOption]? = nil
    var gradientCombos: [GradientCombo]? = nil
    var badgeOptions: [String]? = nil
    var badgeMaxLength: Int? = nil
    var qrStyles: [Option]? = nil
    var customLayouts: [Option]? = nil
    var customElements: [CustomElement]? = nil
    var freeElements: FreeElements? = nil
    var businessPresets: [BusinessPreset]? = nil
    /// Valor que se pinta cuando el diseño no trae la clave.
    var defaults: [String: JSONValue]? = nil
}

/// Un trazo de un ícono de lucide: `[tag, attrs]` en el JSON.
struct IconNode: Decodable, Equatable, Sendable {
    let tag: String
    let attrs: [String: String]

    init(tag: String, attrs: [String: String]) {
        self.tag = tag
        self.attrs = attrs
    }

    init(from decoder: Decoder) throws {
        var c = try decoder.unkeyedContainer()
        tag = try c.decode(String.self)
        let raw = try c.decode([String: JSONValue].self)
        attrs = raw.compactMapValues { value in
            switch value {
            case .string(let s): s
            case .number(let n): String(n)
            default: nil
            }
        }
    }
}

// MARK: - /home

/// Una cifra `nil` no se pudo calcular: se muestra "—", nunca 0.
struct HomeData: Decodable, Equatable, Sendable {
    struct Movement: Decodable, Equatable, Identifiable, Sendable {
        let id: String
        let type: String
        let points: Int
        let createdAt: Date
        let customerName: String?
        let customerPhone: String?
        let cardId: String
        let isUndo: Bool
        let reward: String?
        let undone: Bool?
    }

    let visitsToday: Int?
    let pointsLast7Days: Int?
    let returningLast30Days: Int?
    let totalCustomers: Int?
    let hasEarnedPoints: Bool?
    let recent: [Movement]?
}

// MARK: - /analytics

struct AnalyticsSummary: Decodable, Equatable, Sendable {
    struct LabeledValue: Decodable, Equatable, Sendable { let label: String; let value: Int }
    struct Source: Decodable, Equatable, Sendable { let key: String; let label: String; let value: Int }
    struct CardStat: Decodable, Equatable, Identifiable, Sendable {
        let id: String
        let name: String
        let members: Int
        let totalPoints: Int
        let checkinsMonth: Int
        let active: Int
    }
    struct Cohort: Decodable, Equatable, Sendable {
        /// "2026-10" o "2026-10-01".
        let cohortMonth: String
        let newUsers: Int
        /// Retención en % con un decimal (76.9); 0 si no hubo.
        let m1: Double
        let m2: Double
        let m3: Double
    }

    let totalMembers: Int
    let newThisMonth: Int
    let checkinsThisMonth: Int
    let pointsIssuedThisMonth: Int
    let redemptionsThisMonth: Int
    let activeMembers: Int
    /// Porcentaje entero 0-100.
    let activityRate: Int
    let totalCustomers: Int
    let membersByDay: [LabeledValue]
    let txByHour: [LabeledValue]
    let txByDayOfWeek: [LabeledValue]
    let sourceBreakdown: [Source]
    let cardStats: [CardStat]
    let cohorts: [Cohort]
}

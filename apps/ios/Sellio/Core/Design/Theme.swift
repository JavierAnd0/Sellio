import SwiftUI

/// Identidad visual de Sellio (DESIGN.md). Siempre modo oscuro.
enum Theme {
    // MARK: Colores
    static let bg = Color(hex: 0x0A0A0A)
    static let surface = Color(hex: 0x131110)
    static let surfaceRaised = Color(hex: 0x1C1814)
    static let coral = Color(hex: 0xE8341A)
    static let fg = Color(hex: 0xF5F0EB)
    static let muted = Color(hex: 0x88827D)
    static let error = Color(hex: 0xFF4444)
    static let success = Color(hex: 0x52D699)

    // MARK: Radios
    enum Radius {
        static let input: CGFloat = 10
        static let md: CGFloat = 14
        static let card: CGFloat = 20
        static let sheet: CGFloat = 28
    }

    // MARK: Tipografía
    // Syne y Space Grotesk son fuentes variables. iOS expone sus instancias con estos nombres
    // (Space Grotesk trae "Light" como instancia por defecto, de ahí el prefijo); ThemeTests los verifica.
    private static let displayFont = "Syne-ExtraBold"

    /// Nombres PostScript que la app necesita registrados (los verifica un test).
    static let registeredFontNames = [
        "Syne-ExtraBold", "Syne-Bold",
        "SpaceGrotesk-Light_Regular", "SpaceGrotesk-Light_Medium", "SpaceGrotesk-Light_Bold",
    ]

    /// Títulos y cifras: Syne ExtraBold. No escala con Dynamic Type por ser tamaños de diseño fijos.
    static func display(_ size: CGFloat) -> Font {
        .custom(displayFont, fixedSize: size)
    }

    /// Cuerpo: Space Grotesk, escala con Dynamic Type según el estilo de texto.
    static func body(_ style: Font.TextStyle, weight: Font.Weight = .regular) -> Font {
        .custom(bodyName(for: weight), size: baseSize(for: style), relativeTo: style)
    }

    private static func bodyName(for weight: Font.Weight) -> String {
        switch weight {
        case .bold, .heavy, .black, .semibold: "SpaceGrotesk-Light_Bold"
        case .medium: "SpaceGrotesk-Light_Medium"
        default: "SpaceGrotesk-Light_Regular"
        }
    }

    private static func baseSize(for style: Font.TextStyle) -> CGFloat {
        switch style {
        case .largeTitle: 34
        case .title: 28
        case .title2: 22
        case .title3: 20
        case .headline: 17
        case .body: 17
        case .callout: 16
        case .subheadline: 15
        case .footnote: 13
        case .caption: 12
        case .caption2: 11
        default: 17
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1
        )
    }
}

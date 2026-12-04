import SwiftUI

/// Fondo oscuro con scroll y márgenes comunes de las pantallas de acceso.
struct AuthScaffold<Content: View>: View {
    let title: String
    var subtitle: String?
    @ViewBuilder var content: Content

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(title)
                            .font(Theme.display(28))
                            .foregroundStyle(Theme.fg)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        if let subtitle {
                            Text(subtitle)
                                .font(Theme.body(.body))
                                .foregroundStyle(Theme.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    content
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 16)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .toolbarColorScheme(.dark, for: .navigationBar)
    }
}

/// Mensaje general de error (o de aviso) sobre el formulario.
struct FormBanner: View {
    enum Style { case error, info }
    let text: String
    var style: Style = .error

    var body: some View {
        Text(text)
            .font(Theme.body(.subheadline))
            .foregroundStyle(style == .error ? Theme.error : Theme.fg)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.input)
                    .strokeBorder(style == .error ? Theme.error.opacity(0.6) : Theme.surfaceRaised, lineWidth: 1)
            )
            .accessibilityElement(children: .combine)
            .accessibilityLabel(style == .error ? "Error: \(text)" : text)
    }
}

/// Botón de texto (acciones secundarias) con área táctil de 44 pt.
struct TextLinkButton: View {
    let title: String
    var color: Color = Theme.coral
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(Theme.body(.subheadline, weight: .medium))
                .foregroundStyle(color)
                .frame(maxWidth: .infinity, minHeight: 44)
        }
        .buttonStyle(.plain)
    }
}

/// Botón con contorno (acción secundaria de ancho completo).
struct SecondaryButton: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(Theme.body(.headline, weight: .bold))
                .foregroundStyle(Theme.fg)
                .frame(maxWidth: .infinity, minHeight: 52)
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.md)
                        .strokeBorder(Theme.surfaceRaised, lineWidth: 1.5)
                )
                .contentShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }
}

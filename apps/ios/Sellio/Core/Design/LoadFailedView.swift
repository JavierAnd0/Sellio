import SwiftUI

/// Falla de carga: mensaje y "Reintentar".
struct LoadFailedView: View {
    let message: String
    let retry: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            EmptyState(title: "Algo no cargó", message: message)
            SecondaryButton(title: "Reintentar", action: retry)
                .padding(.horizontal, 24)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// Título de sección del panel.
struct SectionTitle: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text)
            .font(Theme.display(18))
            .foregroundStyle(Theme.fg)
            .accessibilityAddTraits(.isHeader)
    }
}

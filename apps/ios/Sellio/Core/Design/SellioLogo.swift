import SwiftUI

/// Logo de Sellio, igual que `packages/ui/src/components/logo.tsx`: cuadro coral con "S" y "Sellio" + punto coral.
struct SellioLogo: View {
    enum Size {
        case small, medium, large

        /// Lado del cuadro, tamaño de la "S" y del nombre (equivalen a h-7/h-9/h-12, text-xs/sm/lg, text-base/xl/2xl).
        var box: CGFloat { switch self { case .small: 28; case .medium: 36; case .large: 48 } }
        var letter: CGFloat { switch self { case .small: 12; case .medium: 14; case .large: 18 } }
        var name: CGFloat { switch self { case .small: 16; case .medium: 20; case .large: 24 } }
    }

    var size: Size = .medium

    var body: some View {
        HStack(spacing: 10) {
            Text("S")
                .font(Theme.displayFixed(size.letter))
                .foregroundStyle(.white)
                .frame(width: size.box, height: size.box)
                .background(Theme.coral, in: RoundedRectangle(cornerRadius: 8))
            (Text("Sellio").foregroundStyle(Theme.fg) + Text(".").foregroundStyle(Theme.coral))
                .font(Theme.displayFixed(size.name))
                .tracking(-size.name * 0.025)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Sellio")
    }
}

#Preview {
    VStack(spacing: 24) {
        SellioLogo(size: .small)
        SellioLogo(size: .medium)
        SellioLogo(size: .large)
    }
    .padding(40)
    .background(Theme.bg)
}

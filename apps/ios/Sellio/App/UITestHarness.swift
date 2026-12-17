#if DEBUG
import SwiftUI

/// Pantallas sueltas para las pruebas de UI (`SellioUITests`). Solo existen en Debug y solo se abren cuando
/// la prueba lanza la app con `SELLIO_UI_TEST=1` y `SELLIO_UI_TEST_SCREEN`. No usan sesión ni servidor.
enum UITestHarness {
    enum Screen: String {
        /// Bienvenida → registro, con los enlaces legales.
        case welcome
        /// Una pantalla y, encima, el editor de tarjetas (para el gesto de volver).
        case cardBuilder
    }

    static var screen: Screen? {
        let environment = ProcessInfo.processInfo.environment
        guard environment["SELLIO_UI_TEST"] == "1" else { return nil }
        return environment["SELLIO_UI_TEST_SCREEN"].flatMap(Screen.init(rawValue:))
    }
}

struct UITestHarnessView: View {
    let screen: UITestHarness.Screen

    var body: some View {
        switch screen {
        case .welcome:
            OpenedLinkRecorder {
                WelcomeView(auth: PreviewAuth(), session: PreviewSession.make())
            }
            .preferredColorScheme(.dark)
            .tint(Theme.coral)
        case .cardBuilder:
            BuilderHarness()
        }
    }
}

/// Los enlaces que toca la prueba no salen al navegador: se anotan en pantalla («Enlace abierto»)
/// para que la prueba lea a qué dirección iban.
private struct OpenedLinkRecorder<Content: View>: View {
    @ViewBuilder var content: Content
    @State private var opened: URL?

    var body: some View {
        content
            .environment(\.openURL, OpenURLAction { url in
                opened = url
                return .handled
            })
            .overlay(alignment: .top) {
                if let opened {
                    Text(opened.absoluteString)
                        .font(.caption)
                        .foregroundStyle(Theme.fg)
                        .padding(8)
                        .background(Theme.surface)
                        .accessibilityIdentifier("Enlace abierto")
                }
            }
    }
}

private struct BuilderHarness: View {
    @State private var model = CardsViewModel(api: PreviewAPI())

    private static let env = BuilderEnvironment(
        tier: .free,
        previewURL: URL(string: "about:blank")!,
        orgName: "Negocio de prueba",
        logoUrl: nil,
        merchantColor: BuilderEnvironment.fallbackColor,
        seePlans: {}
    )

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                VStack(spacing: 24) {
                    Text("Pantalla anterior")
                        .font(Theme.body(.headline))
                        .foregroundStyle(Theme.fg)
                    NavigationLink("Abrir editor") {
                        CardBuilderView(model: model, editing: nil, initialDraft: BuilderDraft(card: nil), env: Self.env)
                    }
                }
            }
        }
        .preferredColorScheme(.dark)
        .tint(Theme.coral)
    }
}
#endif

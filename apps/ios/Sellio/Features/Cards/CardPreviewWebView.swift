import SwiftUI
import WebKit

/// Lo que recibe `window.sellioSetPreview` en `/embed/card-preview`.
struct PreviewPayload: Encodable, Equatable {
    enum Side: String, Encodable { case front, back }
    /// `card` = la plantilla; `wallet` = el pase tal como queda en Apple Wallet.
    enum View: String, Encodable, CaseIterable { case card, wallet }

    let design: [String: JSONValue]
    let primaryColor: String
    let side: Side
    var view: View = .card
    /// El pase de Wallet los muestra ("Te faltan N para tu premio"); no son parte del diseño.
    var pointsForReward: Int?
    var rewardDescription: String?
    /// Lo que el pase usa para logoText y logo.png: sin esto la vista Wallet mostraría "Tu Negocio" y sin logo.
    var orgName: String?
    var logoUrl: String?
    /// Si viene, la página avisa `rendered:<renderId>` cuando lo pintó (miniaturas, ver `CardSnapshotter`).
    var renderId: String?
}

/// La vista previa real de la tarjeta: la misma que pinta la web, en un `WKWebView` transparente.
/// Protocolo con la página: ella avisa `mounted` (ya puede recibir el diseño) y `ready` (ya pintó la tarjeta).
/// La app manda el diseño al recibir `mounted` y en cada cambio (con 150 ms de espera para no saturar).
struct CardPreviewWebView: UIViewRepresentable {
    enum Status: Equatable { case loading, ready, failed }

    static let handlerName = "sellioPreview"
    static let debounce: Duration = .milliseconds(150)

    let url: URL
    let payload: PreviewPayload
    let onStatus: (Status) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onStatus: onStatus) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // Proxy débil: `WKUserContentController` retiene a su handler y así no se forma un ciclo.
        config.userContentController.add(WeakScriptHandler(context.coordinator), name: Self.handlerName)
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.navigationDelegate = context.coordinator
        // La vista previa la describe la vista SwiftUI que la contiene.
        webView.accessibilityElementsHidden = true
        context.coordinator.webView = webView
        context.coordinator.update(payload)
        webView.load(URLRequest(url: url, timeoutInterval: 15))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.onStatus = onStatus
        context.coordinator.update(payload)
    }

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        coordinator.cancel()
        webView.configuration.userContentController.removeScriptMessageHandler(forName: handlerName)
        webView.navigationDelegate = nil
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        var onStatus: (Status) -> Void
        weak var webView: WKWebView?
        private var latest: PreviewPayload?
        private var sent: PreviewPayload?
        private var mounted = false
        private var pending: Task<Void, Never>?

        init(onStatus: @escaping (Status) -> Void) { self.onStatus = onStatus }

        func update(_ payload: PreviewPayload) {
            guard payload != latest else { return }
            let flipped = latest != nil && (latest?.side != payload.side || latest?.view != payload.view)
            latest = payload
            guard mounted else { return }
            pending?.cancel()
            // Voltear o cambiar a Wallet responde al instante; escribir espera a que el usuario pare un momento.
            if flipped {
                push()
            } else {
                pending = Task { [weak self] in
                    try? await Task.sleep(for: CardPreviewWebView.debounce)
                    guard !Task.isCancelled else { return }
                    self?.push()
                }
            }
        }

        func cancel() {
            pending?.cancel()
            pending = nil
        }

        func received(_ message: String) {
            switch message {
            case "mounted":
                mounted = true
                sent = nil
                push()
            case "ready":
                onStatus(.ready)
            default:
                break
            }
        }

        private func push() {
            guard let webView, let payload = latest, payload != sent,
                  let data = try? JSONEncoder().encode(payload),
                  let json = String(data: data, encoding: .utf8) else { return }
            sent = payload
            webView.evaluateJavaScript("window.sellioSetPreview && window.sellioSetPreview(\(json));")
        }

        // MARK: WKNavigationDelegate

        func webView(
            _ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse
        ) async -> WKNavigationResponsePolicy {
            if let http = navigationResponse.response as? HTTPURLResponse, http.statusCode >= 400 {
                onStatus(.failed)
                return .cancel
            }
            return .allow
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            onStatus(.failed)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            onStatus(.failed)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            mounted = false
            onStatus(.loading)
            webView.reload()
        }
    }
}

/// Reenvía los mensajes de la página al coordinador sin retenerlo.
private final class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    weak var target: CardPreviewWebView.Coordinator?

    init(_ target: CardPreviewWebView.Coordinator) { self.target = target }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? String else { return }
        MainActor.assumeIsolated { target?.received(body) }
    }
}

// MARK: - Vista previa con placeholder y volteo

/// Vista previa fija del builder: muestra la tarjeta (frente o reverso) y se voltea con un toque, o el pase
/// tal como queda en Apple Wallet (el selector de arriba cambia entre las dos).
/// Mientras la página no está lista, o sin conexión, se ve el placeholder con el color y el nombre.
struct CardPreview: View {
    let url: URL
    let design: [String: JSONValue]
    let primaryColor: String
    /// Color del placeholder mientras carga (el propio de la tarjeta si lo tiene).
    var placeholderColor: String?
    let title: String
    let cardType: BuilderDraft.CardType
    var pointsForReward: Int?
    var rewardDescription: String?
    var orgName: String?
    var logoUrl: String?

    /// Alto del selector Tarjeta/Wallet con su espacio: se suma al de la vista previa.
    static let pickerHeight: CGFloat = 48

    @State private var side: PreviewPayload.Side = .front
    @State private var view: PreviewPayload.View = .card
    @State private var status: CardPreviewWebView.Status = .loading
    @State private var turn: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(spacing: 8) {
            Picker("Vista previa", selection: $view) {
                Text("Tarjeta").tag(PreviewPayload.View.card)
                Text("Wallet").tag(PreviewPayload.View.wallet)
            }
            .pickerStyle(.segmented)
            .frame(maxWidth: 220, minHeight: 32)
            .accessibilityHint("Cambia entre la tarjeta y cómo se ve el pase en Apple Wallet")

            preview
        }
        .padding(.top, 8)
    }

    private var payload: PreviewPayload {
        PreviewPayload(
            design: design, primaryColor: primaryColor, side: view == .wallet ? .front : side, view: view,
            pointsForReward: pointsForReward, rewardDescription: rewardDescription,
            orgName: orgName, logoUrl: logoUrl
        )
    }

    private var preview: some View {
        GeometryReader { proxy in
            let width = min(max(proxy.size.width - 32, 120), 380)
            ZStack {
                CardSwatch(colorHex: placeholderColor ?? primaryColor, title: title)
                    .frame(width: width, height: width * CardSwatch.ratio)
                    .opacity(status == .ready ? 0 : 1)
                    .overlay {
                        if status == .loading {
                            ProgressView().tint(Theme.fg).accessibilityHidden(true)
                        }
                    }
                CardPreviewWebView(
                    url: url,
                    payload: payload,
                    onStatus: { status = $0 }
                )
                .opacity(status == .ready ? 1 : 0)
                .allowsHitTesting(false)
            }
            .frame(width: proxy.size.width, height: proxy.size.height)
            .rotation3DEffect(.degrees(turn), axis: (x: 0, y: 1, z: 0), perspective: 0.4)
            .contentShape(Rectangle())
            .onTapGesture { if view == .card { flip() } }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityTitle)
        .accessibilityHint(view == .wallet ? "" : side == .front ? "Toca para ver \(backName)" : "Toca para ver el frente")
        .accessibilityAddTraits(view == .card ? .isButton : [])
        .accessibilityAction { if view == .card { flip() } }
    }

    private var accessibilityTitle: String {
        view == .wallet
            ? "Vista previa del pase en Apple Wallet"
            : "Vista previa de la tarjeta, \(side == .front ? "frente" : "reverso")"
    }

    private var backName: String { cardType == .stamps ? "los sellos" : "los puntos" }

    private func flip() {
        let next: PreviewPayload.Side = side == .front ? .back : .front
        guard !reduceMotion else {
            side = next
            return
        }
        withAnimation(.easeIn(duration: 0.14)) { turn = 90 } completion: {
            side = next
            turn = -90
            withAnimation(.easeOut(duration: 0.16)) { turn = 0 }
        }
    }
}

/// Tarjeta nativa sencilla: color primario de la tarjeta y su nombre. Es el placeholder de la vista previa
/// y de las miniaturas mientras llega la imagen real.
struct CardSwatch: View {
    static let ratio: CGFloat = 230 / 380

    let colorHex: String
    let title: String
    var compact = false

    var body: some View {
        let color = Color(hexString: colorHex) ?? Theme.coral
        RoundedRectangle(cornerRadius: compact ? 8 : Theme.Radius.card)
            .fill(LinearGradient(
                colors: [Color(hex: 0x0E0604), color.opacity(0.55), color],
                startPoint: .topLeading, endPoint: .bottomTrailing
            ))
            .overlay(alignment: .bottomLeading) {
                if !compact {
                    Text(title)
                        .font(Theme.displayFixed(20))
                        .foregroundStyle(Theme.fg)
                        .lineLimit(2)
                        .padding(20)
                }
            }
            .accessibilityHidden(true)
    }
}

extension Color {
    /// `#RRGGBB` (o `RRGGBB`). `nil` si no es un color válido.
    init?(hexString: String) {
        var text = hexString.trimmingCharacters(in: .whitespaces)
        if text.hasPrefix("#") { text.removeFirst() }
        guard text.count == 6, let value = UInt32(text, radix: 16) else { return nil }
        self.init(hex: value)
    }
}

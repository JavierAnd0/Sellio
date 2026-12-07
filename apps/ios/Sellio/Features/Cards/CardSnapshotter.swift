import CryptoKit
import SwiftUI
import UIKit
import WebKit

/// Miniaturas reales de la tarjeta (lista, carrusel de plantillas, plantillas de negocio) sin abrir un
/// `WKWebView` por cada una: un solo `WKWebView` escondido carga `/embed/card-preview`, recibe un diseño a la vez
/// con `renderId`, espera `rendered:<id>` y toma un `takeSnapshot` del rectángulo de la tarjeta.
/// Las imágenes quedan en memoria y en disco (Caches), con el hash del payload como clave: la misma tarjeta con el
/// mismo diseño no se vuelve a pintar.
@MainActor
final class CardSnapshotter: NSObject {
    static let shared = CardSnapshotter()

    /// Tamaño de la página escondida: la tarjeta se pinta a 380 de ancho (el ancho de la web), centrada.
    private static let pageSize = CGSize(width: 412, height: 320)
    private static let renderTimeout: Duration = .seconds(6)
    private static let mountTimeout: Duration = .seconds(15)

    /// Disco: se borran las de más de 30 días y, si pasan de 40 MB, las más viejas.
    nonisolated private static let diskMaxAge: TimeInterval = 30 * 86_400
    nonisolated private static let diskMaxBytes = 40 * 1024 * 1024

    private let memory = NSCache<NSString, UIImage>()
    private var webView: WKWebView?
    private var loadedURL: URL?
    private var mounted = false
    /// Cada espera tiene su id: el tope de tiempo de una espera vieja no falla a las de una carga nueva.
    private var mountWaiters: [UUID: CheckedContinuation<Bool, Never>] = [:]
    private var renderWaiters: [String: CheckedContinuation<Bool, Never>] = [:]
    private var inFlight: [String: Task<UIImage?, Never>] = [:]
    /// Una página, un diseño a la vez.
    private var chain: Task<Void, Never>?

    private override init() {
        super.init()
        memory.countLimit = 120
        // Con costo en bytes: unas 20 miniaturas @3x, no cientos de MB antes de que el sistema avise.
        memory.totalCostLimit = 64 * 1024 * 1024
        Task.detached(priority: .utility) { Self.pruneDisk() }
    }

    /// Clave de caché: el payload (sin `renderId`), el servidor que pinta y la versión de la app. Cambiar de
    /// servidor (dev/prod) o actualizar la app no reutiliza imágenes pintadas por otra versión de las plantillas.
    static func cacheKey(for payload: PreviewPayload, pageURL: URL) -> String {
        var copy = payload
        copy.renderId = nil
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        var data = (try? encoder.encode(copy)) ?? Data()
        data.append(Data(pageURL.absoluteString.utf8))
        data.append(Data(appVersion.utf8))
        return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private static let appVersion: String = {
        let info = Bundle.main.infoDictionary
        return "\(info?["CFBundleShortVersionString"] as? String ?? "")+\(info?["CFBundleVersion"] as? String ?? "")"
    }()

    /// Imagen ya pintada (memoria o disco), sin pintar nada.
    func cachedImage(for payload: PreviewPayload, pageURL: URL) -> UIImage? {
        let key = Self.cacheKey(for: payload, pageURL: pageURL)
        if let image = memory.object(forKey: key as NSString) { return image }
        if let data = try? Data(contentsOf: Self.diskURL(key)), let image = UIImage(data: data, scale: UITraitCollection.current.displayScale) {
            remember(image, key: key)
            return image
        }
        return nil
    }

    private func remember(_ image: UIImage, key: String) {
        let pixels = image.size.width * image.scale * image.size.height * image.scale
        memory.setObject(image, forKey: key as NSString, cost: Int(pixels) * 4)
    }

    /// Miniatura de la tarjeta (frente o reverso; nunca la vista Wallet). `nil` sin red o si la página falla:
    /// quien la pide muestra su placeholder.
    func image(for payload: PreviewPayload, pageURL: URL) async -> UIImage? {
        if let cached = cachedImage(for: payload, pageURL: pageURL) { return cached }
        let key = Self.cacheKey(for: payload, pageURL: pageURL)
        if let running = inFlight[key] { return await running.value }

        let previous = chain
        let task = Task<UIImage?, Never> { [weak self] in
            await previous?.value
            guard let self, !Task.isCancelled else { return nil }
            return await self.render(payload, key: key, pageURL: pageURL)
        }
        inFlight[key] = task
        chain = Task { _ = await task.value }
        let image = await task.value
        inFlight[key] = nil
        return image
    }

    // MARK: - Pintar

    private func render(_ payload: PreviewPayload, key: String, pageURL: URL) async -> UIImage? {
        guard await ensureMounted(pageURL), let webView else { return nil }
        var request = payload
        let renderId = UUID().uuidString
        request.renderId = renderId
        guard let data = try? JSONEncoder().encode(request), let json = String(data: data, encoding: .utf8) else { return nil }

        let rendered = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            renderWaiters[renderId] = continuation
            webView.evaluateJavaScript("window.sellioSetPreview && window.sellioSetPreview(\(json));")
            Task { [weak self] in
                try? await Task.sleep(for: Self.renderTimeout)
                self?.resolveRender(renderId, ok: false)
            }
        }
        guard rendered else { return nil }

        let rect = await cardRect(in: webView)
        let config = WKSnapshotConfiguration()
        config.rect = rect
        config.afterScreenUpdates = true
        guard let image = try? await webView.takeSnapshot(configuration: config) else { return nil }
        remember(image, key: key)
        if let png = image.pngData() {
            try? FileManager.default.createDirectory(at: Self.diskFolder, withIntermediateDirectories: true)
            try? png.write(to: Self.diskURL(key), options: .atomic)
        }
        return image
    }

    /// Rectángulo de la tarjeta dentro de la página (el primer hijo de `<main>`). Si no se puede leer, el centro.
    private func cardRect(in webView: WKWebView) async -> CGRect {
        let script = """
        (() => { const el = document.querySelector('main')?.firstElementChild; if (!el) return null;
        const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()
        """
        if let values = try? await webView.evaluateJavaScript(script) as? [Double], values.count == 4, values[2] > 0 {
            return CGRect(x: values[0], y: values[1], width: values[2], height: values[3])
        }
        let width = min(Self.pageSize.width - 32, 380)
        let height = (width * CardSwatch.ratio).rounded()
        return CGRect(x: (Self.pageSize.width - width) / 2, y: (Self.pageSize.height - height) / 2, width: width, height: height)
    }

    // MARK: - Página escondida

    private func ensureMounted(_ url: URL) async -> Bool {
        if mounted, loadedURL == url, webView?.window != nil { return true }
        if webView == nil || loadedURL != url || webView?.window == nil { load(url) }
        // Sin ventana no hay página: no tiene sentido esperar el tope.
        guard webView != nil else { return false }
        let waiter = UUID()
        return await withCheckedContinuation { continuation in
            if mounted {
                continuation.resume(returning: true)
                return
            }
            mountWaiters[waiter] = continuation
            Task { [weak self] in
                try? await Task.sleep(for: Self.mountTimeout)
                self?.mountWaiters.removeValue(forKey: waiter)?.resume(returning: false)
            }
        }
    }

    private func load(_ url: URL) {
        teardown()
        guard let window = Self.hostWindow() else { return }
        let config = WKWebViewConfiguration()
        config.userContentController.add(SnapshotMessageProxy(self), name: CardPreviewWebView.handlerName)
        let webView = WKWebView(frame: CGRect(origin: .zero, size: Self.pageSize), configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        // Sin márgenes de zona segura: si no, la página se corre hacia abajo y el recorte sale desplazado.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isUserInteractionEnabled = false
        webView.accessibilityElementsHidden = true
        webView.navigationDelegate = self
        // Debajo de toda la app: dentro de la ventana (para que WebKit pinte) pero tapada por la interfaz.
        window.insertSubview(webView, at: 0)
        self.webView = webView
        loadedURL = url
        mounted = false
        webView.load(URLRequest(url: url, timeoutInterval: 15))
    }

    private func teardown() {
        guard let webView else { return }
        webView.configuration.userContentController.removeScriptMessageHandler(forName: CardPreviewWebView.handlerName)
        webView.navigationDelegate = nil
        webView.removeFromSuperview()
        self.webView = nil
        mounted = false
    }

    private static func hostWindow() -> UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
    }

    fileprivate func received(_ message: String) {
        if message == "mounted" {
            resolveMount(ok: true)
        } else if message.hasPrefix("rendered:") {
            resolveRender(String(message.dropFirst("rendered:".count)), ok: true)
        }
    }

    private func resolveMount(ok: Bool) {
        if ok { mounted = true }
        let waiters = mountWaiters.values
        mountWaiters = [:]
        waiters.forEach { $0.resume(returning: ok) }
    }

    private func resolveRender(_ id: String, ok: Bool) {
        renderWaiters.removeValue(forKey: id)?.resume(returning: ok)
    }

    // MARK: - Disco

    private static var diskFolder: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("card-thumbnails-v2")
    }

    private static func diskURL(_ key: String) -> URL { diskFolder.appendingPathComponent("\(key).png") }

    /// Limpia el disco: fuera lo de más de 30 días y, si aún pasa del tope, lo más viejo primero.
    nonisolated static func pruneDisk(now: Date = Date()) {
        let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("card-thumbnails-v2")
        let keys: [URLResourceKey] = [.contentModificationDateKey, .fileSizeKey]
        guard let files = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: keys) else { return }
        var kept: [(url: URL, date: Date, size: Int)] = []
        for file in files {
            let values = try? file.resourceValues(forKeys: Set(keys))
            let date = values?.contentModificationDate ?? .distantPast
            if now.timeIntervalSince(date) > diskMaxAge {
                try? FileManager.default.removeItem(at: file)
            } else {
                kept.append((file, date, values?.fileSize ?? 0))
            }
        }
        var total = kept.reduce(0) { $0 + $1.size }
        for file in kept.sorted(by: { $0.date < $1.date }) where total > diskMaxBytes {
            try? FileManager.default.removeItem(at: file.url)
            total -= file.size
        }
    }
}

extension CardSnapshotter: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        teardown()
        resolveMount(ok: false)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        teardown()
        resolveMount(ok: false)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        teardown()
        resolveMount(ok: false)
    }
}

/// Reenvía los mensajes de la página sin que `WKUserContentController` retenga al snapshotter.
private final class SnapshotMessageProxy: NSObject, WKScriptMessageHandler {
    weak var target: CardSnapshotter?

    init(_ target: CardSnapshotter) { self.target = target }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? String else { return }
        MainActor.assumeIsolated { target?.received(body) }
    }
}

// MARK: - Vista

/// Miniatura de la tarjeta: muestra el placeholder con su color hasta que llega la imagen real.
/// `debounce` espera a que el diseño deje de cambiar (el carrusel de plantillas sigue al borrador).
struct CardThumbnail: View {
    let payload: PreviewPayload
    let pageURL: URL
    let placeholderColor: String
    var cornerRadius: CGFloat = 8
    var debounce: Duration = .zero

    @State private var image: UIImage?

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .transition(.opacity)
            } else {
                CardSwatch(colorHex: placeholderColor, title: "", compact: true)
            }
        }
        .aspectRatio(1 / CardSwatch.ratio, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius))
        .accessibilityHidden(true)
        .task(id: CardSnapshotter.cacheKey(for: payload, pageURL: pageURL)) {
            let snapshotter = CardSnapshotter.shared
            if let cached = snapshotter.cachedImage(for: payload, pageURL: pageURL) {
                image = cached
                return
            }
            if debounce > .zero {
                try? await Task.sleep(for: debounce)
                if Task.isCancelled { return }
            }
            let rendered = await snapshotter.image(for: payload, pageURL: pageURL)
            if Task.isCancelled { return }
            withAnimation(.easeOut(duration: 0.2)) { image = rendered ?? image }
        }
    }
}

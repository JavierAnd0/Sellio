import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit
import WebKit

// MARK: - QR de check-in

/// QR del link de check-in (`publicUrl`), generado en el teléfono con `CIFilter.qrCodeGenerator`.
enum CheckInQR {
    /// Negro sobre blanco con margen, como el PNG que baja la web. `nil` si el texto no cabe en un QR.
    static func image(for url: URL, side: CGFloat = 1024) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(url.absoluteString.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage else { return nil }
        let scale = side / output.extent.width
        let scaled = output.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        let context = CIContext()
        guard let cg = context.createCGImage(scaled, from: scaled.extent) else { return nil }
        let qr = UIImage(cgImage: cg)
        // Margen blanco alrededor: los lectores lo necesitan.
        let margin = side * 0.08
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let canvas = CGSize(width: side + 2 * margin, height: side + 2 * margin)
        return UIGraphicsImageRenderer(size: canvas, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: canvas))
            ctx.cgContext.interpolationQuality = .none
            qr.draw(in: CGRect(x: margin, y: margin, width: side, height: side))
        }
    }
}

/// Hoja con el QR de check-in para mostrar en pantalla o compartir como imagen.
struct CheckInQRSheet: View {
    let card: Card
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                VStack(spacing: 20) {
                    if let image = CheckInQR.image(for: card.publicUrl) {
                        Image(uiImage: image)
                            .interpolation(.none)
                            .resizable()
                            .scaledToFit()
                            .frame(maxWidth: 300)
                            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
                            .accessibilityLabel("Código QR de check-in de \(card.name)")
                        Text("Tus clientes lo escanean con la cámara para unirse y sumar.")
                            .font(Theme.body(.subheadline))
                            .foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.center)
                        ShareLink(
                            item: Image(uiImage: image),
                            preview: SharePreview("QR de \(card.name)", image: Image(uiImage: image))
                        ) {
                            Label("Compartir QR", systemImage: "square.and.arrow.up")
                                .font(Theme.body(.headline, weight: .bold))
                                .foregroundStyle(Theme.fg)
                                .frame(maxWidth: .infinity, minHeight: 52)
                                .background(Theme.coral, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
                        }
                    } else {
                        Text("No pudimos generar el QR.").foregroundStyle(Theme.muted)
                    }
                }
                .padding(24)
            }
            .navigationTitle("QR de check-in")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }.foregroundStyle(Theme.fg)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}

// MARK: - Póster QR

/// El póster imprimible de la web (`/embed/qr-poster/{id}`), pedido con el token de la sesión.
/// Se imprime con `UIPrintInteractionController` o se comparte como PDF (`WKWebView.createPDF`).
struct QRPosterView: View {
    let card: Card
    let url: URL
    let token: @Sendable () async throws -> String

    @State private var controller = PosterController()

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            PosterWebView(controller: controller)
                .opacity(controller.status == .ready ? 1 : 0)
            switch controller.status {
            case .loading:
                ProgressView().tint(Theme.coral).accessibilityLabel("Cargando el póster")
            case .failed(let message):
                LoadFailedView(message: message) { Task { await controller.load(url: url, token: token) } }
            case .ready:
                EmptyView()
            }
        }
        .navigationTitle("Póster QR")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { controller.print(jobName: "Póster QR · \(card.name)") } label: {
                    Image(systemName: "printer")
                }
                .accessibilityLabel("Imprimir")
                .disabled(controller.status != .ready)
                if let pdf = controller.pdf {
                    ShareLink(item: pdf, preview: SharePreview("Póster QR · \(card.name)")) {
                        Image(systemName: "square.and.arrow.up")
                    }
                    .accessibilityLabel("Compartir PDF")
                }
            }
        }
        .tint(Theme.fg)
        .task { await controller.load(url: url, token: token) }
    }
}

/// Estado del póster y el `WKWebView` que lo pinta.
@MainActor
@Observable
final class PosterController: NSObject, WKNavigationDelegate {
    enum Status: Equatable {
        case loading
        case ready
        case failed(String)
    }

    private(set) var status: Status = .loading
    /// PDF del póster listo para compartir (se arma cuando la página termina de cargar).
    private(set) var pdf: PosterPDF?
    /// `lazy`: SwiftUI puede crear el controlador varias veces al armar la vista (`@State` inicial) y solo usa
    /// el primero; así los descartados no crean un `WKWebView` cada uno.
    @ObservationIgnored lazy var webView: WKWebView = {
        // El póster tiene proporción A4 y se diseñó a 576 px: en un teléfono angosto el QR queda cortado.
        // Con `zoom` la página se arma a 620 px de ancho y cabe casi entera (la hoja impresa y el PDF salen completos).
        let fit = """
        (() => { const z = Math.min(1, window.innerWidth / 620);
        const root = document.documentElement;
        root.style.webkitTextSizeAdjust = 'none';
        root.style.zoom = String(z); })();
        """
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(
            WKUserScript(source: fit, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        )
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.navigationDelegate = self
        return webView
    }()

    /// Solo el pedido del documento lleva el token: la página no hace otros pedidos con sesión.
    func load(url: URL, token: @Sendable () async throws -> String) async {
        status = .loading
        pdf = nil
        let value: String
        do {
            value = try await token()
        } catch {
            status = .failed(APIError.unauthorized.message)
            return
        }
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.setValue("Bearer \(value)", forHTTPHeaderField: "Authorization")
        webView.load(request)
    }

    func print(jobName: String) {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = jobName
        let printer = UIPrintInteractionController.shared
        printer.printInfo = info
        printer.printFormatter = webView.viewPrintFormatter()
        printer.present(animated: true)
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if let http = navigationResponse.response as? HTTPURLResponse, http.statusCode >= 400 {
            status = .failed(Self.message(for: http.statusCode))
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        status = .ready
        Task { await makePDF() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if case .failed = status { return }
        status = .failed(APIError.network.message)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        status = .failed(APIError.network.message)
    }

    private func makePDF() async {
        guard let data = try? await webView.pdf(configuration: WKPDFConfiguration()) else { return }
        pdf = PosterPDF(data: data)
    }

    static func message(for status: Int) -> String {
        switch status {
        case 401: APIError.unauthorized.message
        case 403: "No tienes permiso para ver este póster."
        case 404: "No encontramos esta tarjeta."
        default: APIError.server.message
        }
    }
}

/// PDF compartible: se exporta como archivo `poster-qr.pdf`.
struct PosterPDF: Transferable {
    let data: Data

    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .pdf) { $0.data }
            .suggestedFileName("poster-qr.pdf")
    }
}

private struct PosterWebView: UIViewRepresentable {
    let controller: PosterController

    func makeUIView(context: Context) -> WKWebView { controller.webView }
    func updateUIView(_ webView: WKWebView, context: Context) {}
}

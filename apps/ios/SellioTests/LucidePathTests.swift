import SwiftUI
import Testing
@testable import Sellio

@Suite struct LucidePathTests {
    private func bounds(_ path: Path) -> CGRect { path.boundingRect }

    private func near(_ a: CGFloat, _ b: CGFloat) -> Bool { abs(a - b) < 0.01 }

    @Test func parsesCheckWithImplicitLines() {
        // "M20 6 9 17l-5-5": tras un M, los pares siguen como líneas.
        let rect = bounds(LucidePath.parse(d: "M20 6 9 17l-5-5"))
        #expect(near(rect.minX, 4) && near(rect.maxX, 20))
        #expect(near(rect.minY, 6) && near(rect.maxY, 17))
    }

    @Test func horizontalVerticalAndClose() {
        let rect = bounds(LucidePath.parse(d: "M2 2h10v5H2z"))
        #expect(rect == CGRect(x: 2, y: 2, width: 10, height: 5))
    }

    @Test func compactNumbersAndArcFlags() {
        // Números pegados ("1.5.5" = 1.5 y .5) y banderas del arco pegadas ("011").
        let tokens = LucidePath.numbers(in: "1.5.5-2,3e1")
        #expect(tokens == [1.5, 0.5, -2, 30])
        let arc = bounds(LucidePath.parse(d: "M4 12a8 8 0 0116 0"))
        #expect(near(arc.minX, 4) && near(arc.maxX, 20))
        #expect(near(arc.minY, 4) && near(arc.maxY, 12))
    }

    @Test func semicircleArcSweepsTheRightWay() {
        // De (2,12) a (22,12) con sweep=1: la mitad de arriba (y menor) en pantalla.
        let top = bounds(LucidePath.parse(d: "M2 12a10 10 0 0 1 20 0"))
        #expect(near(top.minY, 2) && near(top.maxY, 12))
        let bottom = bounds(LucidePath.parse(d: "M2 12a10 10 0 0 0 20 0"))
        #expect(near(bottom.minY, 12) && near(bottom.maxY, 22))
    }

    @Test func curvesAndSmoothCurves() {
        let path = LucidePath.parse(d: "M3 12c0-3 2-5 5-5s5 2 5 5q2 3 4 0t4 0")
        #expect(!path.isEmpty)
        #expect(near(path.currentPoint?.x ?? 0, 21) && near(path.currentPoint?.y ?? 0, 12))
    }

    @Test func shapes() {
        let circle = LucidePath.path(for: IconNode(tag: "circle", attrs: ["cx": "12", "cy": "12", "r": "10"]))
        #expect(bounds(circle) == CGRect(x: 2, y: 2, width: 20, height: 20))
        let rect = LucidePath.path(for: IconNode(tag: "rect", attrs: ["x": "3", "y": "4", "width": "18", "height": "16", "rx": "2"]))
        #expect(bounds(rect) == CGRect(x: 3, y: 4, width: 18, height: 16))
        let line = LucidePath.path(for: IconNode(tag: "line", attrs: ["x1": "1", "y1": "2", "x2": "5", "y2": "9"]))
        #expect(bounds(line) == CGRect(x: 1, y: 2, width: 4, height: 7))
        let polyline = LucidePath.path(for: IconNode(tag: "polyline", attrs: ["points": "22 7 13.5 15.5 8.5 10.5 2 17"]))
        #expect(bounds(polyline) == CGRect(x: 2, y: 7, width: 20, height: 10))
        #expect(LucidePath.path(for: IconNode(tag: "desconocido", attrs: [:])).isEmpty)
    }

    @Test func onlyFilledNodesAreFilled() {
        let nodes = [
            IconNode(tag: "circle", attrs: ["cx": "7.5", "cy": "7.5", "r": ".5", "fill": "currentColor"]),
            IconNode(tag: "path", attrs: ["d": "M2 2h4"]),
        ]
        #expect(bounds(LucidePath.filledPath(for: nodes)) == CGRect(x: 7, y: 7, width: 1, height: 1))
    }

    /// Todos los íconos del catálogo se dibujan dentro del lienzo de 24×24.
    @Test func everyCatalogIconFitsTheCanvas() throws {
        let catalog = try JSONDecoder.sellio.decode(Catalog.self, from: fixture("catalog"))
        for icon in catalog.stampIcons where icon.id != "custom" {
            let path = LucidePath.path(for: icon.nodes ?? [])
            #expect(!path.isEmpty, "\(icon.id) vacío")
            let rect = bounds(path)
            #expect(rect.minX >= -0.5 && rect.minY >= -0.5 && rect.maxX <= 24.5 && rect.maxY <= 24.5, "\(icon.id) fuera: \(rect)")
        }
    }
}

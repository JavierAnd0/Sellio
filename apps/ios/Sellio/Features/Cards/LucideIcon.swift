import SwiftUI

/// Dibuja los íconos de lucide que manda `/catalog` (`stampIcons[].nodes`): los mismos trazos que la web y el pase
/// de Wallet (`STAMP_ICON_NODES`), sobre un lienzo de 24×24 con trazo 2, sin relleno y puntas redondeadas.
enum LucidePath {
    /// Lado del lienzo de lucide.
    static let canvas: CGFloat = 24

    /// Todos los trazos del ícono en coordenadas de 24×24. Lo que no se entiende se ignora (no rompe el ícono).
    static func path(for nodes: [IconNode]) -> Path {
        var path = Path()
        for node in nodes { path.addPath(self.path(for: node)) }
        return path
    }

    /// Solo los nodos con `fill` (puntos de la paleta, la etiqueta…): se rellenan además de trazarse.
    static func filledPath(for nodes: [IconNode]) -> Path {
        var path = Path()
        for node in nodes where node.attrs["fill"].map({ $0 != "none" }) == true {
            path.addPath(self.path(for: node))
        }
        return path
    }

    static func path(for node: IconNode) -> Path {
        let a = node.attrs
        func n(_ key: String) -> CGFloat? { a[key].flatMap { Double($0) }.map { CGFloat($0) } }
        switch node.tag {
        case "path":
            return a["d"].map(parse(d:)) ?? Path()
        case "circle":
            guard let cx = n("cx"), let cy = n("cy"), let r = n("r") else { return Path() }
            return Path(ellipseIn: CGRect(x: cx - r, y: cy - r, width: 2 * r, height: 2 * r))
        case "ellipse":
            guard let cx = n("cx"), let cy = n("cy"), let rx = n("rx"), let ry = n("ry") else { return Path() }
            return Path(ellipseIn: CGRect(x: cx - rx, y: cy - ry, width: 2 * rx, height: 2 * ry))
        case "rect":
            guard let w = n("width"), let h = n("height") else { return Path() }
            let rect = CGRect(x: n("x") ?? 0, y: n("y") ?? 0, width: w, height: h)
            // SVG: si falta uno de los radios vale lo mismo que el otro.
            let rx = n("rx") ?? n("ry") ?? 0
            let ry = n("ry") ?? rx
            guard rx > 0 || ry > 0 else { return Path(rect) }
            return Path(roundedRect: rect, cornerSize: CGSize(width: min(rx, w / 2), height: min(ry, h / 2)))
        case "line":
            guard let x1 = n("x1"), let y1 = n("y1"), let x2 = n("x2"), let y2 = n("y2") else { return Path() }
            var p = Path()
            p.move(to: CGPoint(x: x1, y: y1))
            p.addLine(to: CGPoint(x: x2, y: y2))
            return p
        case "polyline", "polygon":
            let values = numbers(in: a["points"] ?? "")
            var p = Path()
            var index = 0
            while index + 1 < values.count {
                let point = CGPoint(x: values[index], y: values[index + 1])
                if index == 0 { p.move(to: point) } else { p.addLine(to: point) }
                index += 2
            }
            if node.tag == "polygon", !p.isEmpty { p.closeSubpath() }
            return p
        default:
            return Path()
        }
    }

    // MARK: - Atributo `d`

    /// Intérprete de `d` de SVG: M L H V C S Q T A Z (mayúsculas absolutas, minúsculas relativas).
    static func parse(d: String) -> Path {
        var tokens = Tokenizer(d)
        var path = Path()
        var current = CGPoint.zero
        var start = CGPoint.zero
        var lastControl: CGPoint?
        var lastCommand: Character = " "
        var command: Character?

        while let next = tokens.peekCommandOrNumber() {
            if case .command(let c) = next {
                tokens.consumeCommand()
                command = c
                if c == "Z" || c == "z" {
                    path.closeSubpath()
                    current = start
                    lastControl = nil
                    lastCommand = c
                    continue
                }
            }
            guard let c = command else { break }
            let relative = c.isLowercase
            func point() -> CGPoint? {
                guard let x = tokens.number(), let y = tokens.number() else { return nil }
                return relative ? CGPoint(x: current.x + x, y: current.y + y) : CGPoint(x: x, y: y)
            }

            switch c.uppercased().first {
            case "M":
                guard let p = point() else { return path }
                path.move(to: p)
                current = p
                start = p
                lastControl = nil
                // Los pares que siguen a un M son L implícitas.
                command = relative ? "l" : "L"
            case "L":
                guard let p = point() else { return path }
                path.addLine(to: p)
                current = p
                lastControl = nil
            case "H":
                guard let x = tokens.number() else { return path }
                current = CGPoint(x: relative ? current.x + x : x, y: current.y)
                path.addLine(to: current)
                lastControl = nil
            case "V":
                guard let y = tokens.number() else { return path }
                current = CGPoint(x: current.x, y: relative ? current.y + y : y)
                path.addLine(to: current)
                lastControl = nil
            case "C":
                guard let c1 = point(), let c2 = point(), let p = point() else { return path }
                path.addCurve(to: p, control1: c1, control2: c2)
                lastControl = c2
                current = p
            case "S":
                let c1 = "CcSs".contains(lastCommand) ? reflect(lastControl, around: current) : current
                guard let c2 = point(), let p = point() else { return path }
                path.addCurve(to: p, control1: c1, control2: c2)
                lastControl = c2
                current = p
            case "Q":
                guard let q = point(), let p = point() else { return path }
                path.addQuadCurve(to: p, control: q)
                lastControl = q
                current = p
            case "T":
                let q = "QqTt".contains(lastCommand) ? reflect(lastControl, around: current) : current
                guard let p = point() else { return path }
                path.addQuadCurve(to: p, control: q)
                lastControl = q
                current = p
            case "A":
                guard let rx = tokens.number(), let ry = tokens.number(), let rotation = tokens.number(),
                      let large = tokens.flag(), let sweep = tokens.flag(), let p = point() else { return path }
                addArc(to: &path, from: current, to: p, rx: rx, ry: ry, rotation: rotation, largeArc: large, sweep: sweep)
                current = p
                lastControl = nil
            default:
                return path
            }
            lastCommand = c
        }
        return path
    }

    private static func reflect(_ control: CGPoint?, around point: CGPoint) -> CGPoint {
        guard let control else { return point }
        return CGPoint(x: 2 * point.x - control.x, y: 2 * point.y - control.y)
    }

    /// Arco elíptico de SVG (forma de extremos) convertido a curvas de Bézier (SVG 1.1, apéndice F.6).
    static func addArc(
        to path: inout Path, from p0: CGPoint, to p1: CGPoint, rx rxIn: CGFloat, ry ryIn: CGFloat,
        rotation: CGFloat, largeArc: Bool, sweep: Bool
    ) {
        if p0 == p1 { return }
        var rx = abs(rxIn), ry = abs(ryIn)
        guard rx > 0, ry > 0 else {
            path.addLine(to: p1)
            return
        }
        let phi = rotation * .pi / 180
        let cosPhi = cos(phi), sinPhi = sin(phi)
        let dx = (p0.x - p1.x) / 2, dy = (p0.y - p1.y) / 2
        let x1p = cosPhi * dx + sinPhi * dy
        let y1p = -sinPhi * dx + cosPhi * dy

        // Radios demasiado chicos: se agrandan lo justo.
        let lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
        if lambda > 1 {
            rx *= sqrt(lambda)
            ry *= sqrt(lambda)
        }

        let num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
        let den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
        var coef = den == 0 ? 0 : sqrt(max(0, num / den))
        if largeArc == sweep { coef = -coef }
        let cxp = coef * (rx * y1p / ry)
        let cyp = coef * -(ry * x1p / rx)
        let cx = cosPhi * cxp - sinPhi * cyp + (p0.x + p1.x) / 2
        let cy = sinPhi * cxp + cosPhi * cyp + (p0.y + p1.y) / 2

        func angle(_ ux: CGFloat, _ uy: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> CGFloat {
            let dot = ux * vx + uy * vy
            let len = sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy)
            var a = acos(max(-1, min(1, dot / len)))
            if ux * vy - uy * vx < 0 { a = -a }
            return a
        }
        let theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
        var delta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
        if !sweep, delta > 0 { delta -= 2 * .pi }
        if sweep, delta < 0 { delta += 2 * .pi }

        // Un segmento de Bézier por cada cuarto de vuelta como máximo.
        let segments = max(1, Int(ceil(abs(delta) / (.pi / 2))))
        let step = delta / CGFloat(segments)
        let k = 4 / 3 * tan(step / 4)
        func pointAt(_ t: CGFloat) -> CGPoint {
            let x = rx * cos(t), y = ry * sin(t)
            return CGPoint(x: cosPhi * x - sinPhi * y + cx, y: sinPhi * x + cosPhi * y + cy)
        }
        func derivative(_ t: CGFloat) -> CGPoint {
            let x = -rx * sin(t), y = ry * cos(t)
            return CGPoint(x: cosPhi * x - sinPhi * y, y: sinPhi * x + cosPhi * y)
        }
        var t = theta1
        for index in 0..<segments {
            let t2 = t + step
            let a = pointAt(t), b = index == segments - 1 ? p1 : pointAt(t2)
            let da = derivative(t), db = derivative(t2)
            path.addCurve(
                to: b,
                control1: CGPoint(x: a.x + k * da.x, y: a.y + k * da.y),
                control2: CGPoint(x: b.x - k * db.x, y: b.y - k * db.y)
            )
            t = t2
        }
    }

    /// Números de una lista de SVG (`points`): separados por comas o espacios, con signos pegados.
    static func numbers(in text: String) -> [CGFloat] {
        var tokens = Tokenizer(text)
        var values: [CGFloat] = []
        while let value = tokens.number() { values.append(value) }
        return values
    }

    /// Lee comandos y números de `d` (acepta `1.5.5` = 1.5 y .5, `-1-2`, exponentes y banderas pegadas `011`).
    struct Tokenizer {
        enum Token: Equatable { case command(Character), number }

        private let chars: [Character]
        private var index = 0

        init(_ text: String) { chars = Array(text) }

        private mutating func skipSeparators() {
            while index < chars.count, chars[index] == " " || chars[index] == "," || chars[index].isNewline || chars[index] == "\t" {
                index += 1
            }
        }

        mutating func peekCommandOrNumber() -> Token? {
            skipSeparators()
            guard index < chars.count else { return nil }
            let c = chars[index]
            if c.isLetter, c != "e", c != "E" { return .command(c) }
            return .number
        }

        mutating func consumeCommand() { index += 1 }

        /// Bandera de un arco: un solo `0` o `1`, aunque venga pegada al número siguiente.
        mutating func flag() -> Bool? {
            skipSeparators()
            guard index < chars.count, chars[index] == "0" || chars[index] == "1" else { return nil }
            defer { index += 1 }
            return chars[index] == "1"
        }

        mutating func number() -> CGFloat? {
            skipSeparators()
            guard index < chars.count else { return nil }
            var text = ""
            var seenDot = false
            var seenExp = false
            if chars[index] == "-" || chars[index] == "+" {
                text.append(chars[index])
                index += 1
            }
            while index < chars.count {
                let c = chars[index]
                if c.isNumber {
                    text.append(c)
                } else if c == ".", !seenDot, !seenExp {
                    seenDot = true
                    text.append(c)
                } else if (c == "e" || c == "E"), !seenExp, !text.isEmpty {
                    seenExp = true
                    text.append(c)
                    if index + 1 < chars.count, chars[index + 1] == "-" || chars[index + 1] == "+" {
                        index += 1
                        text.append(chars[index])
                    }
                } else {
                    break
                }
                index += 1
            }
            guard let value = Double(text) else { return nil }
            return CGFloat(value)
        }
    }
}

/// Ícono de lucide escalado al marco, trazado con el color actual (`foregroundStyle`).
struct LucideIconView: View {
    let nodes: [IconNode]

    var body: some View {
        GeometryReader { proxy in
            let side = min(proxy.size.width, proxy.size.height)
            let scale = side / LucidePath.canvas
            let transform = CGAffineTransform(scaleX: scale, y: scale)
                .concatenating(CGAffineTransform(
                    translationX: (proxy.size.width - side) / 2, y: (proxy.size.height - side) / 2
                ))
            ZStack {
                LucidePath.filledPath(for: nodes).applying(transform).fill()
                LucidePath.path(for: nodes).applying(transform)
                    .stroke(style: StrokeStyle(lineWidth: 2 * scale, lineCap: .round, lineJoin: .round))
            }
        }
        .accessibilityHidden(true)
    }
}

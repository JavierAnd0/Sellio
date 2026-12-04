import Foundation
@testable import Sellio

/// API falsa por ruta: devuelve el JSON (o el error) guardado para cada `path` y cuenta las llamadas.
final class ScriptedAPI: APIClientProtocol, @unchecked Sendable {
    private let lock = NSLock()
    private var routes: [String: Result<Data, Error>] = [:]
    private var calls: [String: Int] = [:]
    private var bodies: [String: Data] = [:]
    /// Pausa cada respuesta para probar llamadas simultáneas.
    var delay: Duration?

    func set(_ path: String, data: Data) { lock.withLock { routes[path] = .success(data) } }
    func set(_ path: String, error: Error) { lock.withLock { routes[path] = .failure(error) } }
    func callCount(_ path: String) -> Int { lock.withLock { calls[path] ?? 0 } }
    /// Cuerpo JSON de la última llamada a `path` (nil si no tuvo cuerpo).
    func lastBody(_ path: String) -> Data? { lock.withLock { bodies[path] } }

    func send<R: Decodable>(_ e: Endpoint<R>) async throws -> R {
        let body = try e.body.map { try JSONEncoder.sellio.encode($0) }
        let route = lock.withLock { () -> Result<Data, Error>? in
            calls[e.path, default: 0] += 1
            if let body { bodies[e.path] = body }
            return routes[e.path]
        }
        if let delay { try await Task.sleep(for: delay) }
        guard let route else { throw APIError.server }
        return try JSONDecoder.sellio.decode(R.self, from: route.get())
    }
}

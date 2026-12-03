import Foundation
@testable import Sellio

/// API falsa por ruta: devuelve el JSON (o el error) guardado para cada `path` y cuenta las llamadas.
final class ScriptedAPI: APIClientProtocol, @unchecked Sendable {
    private let lock = NSLock()
    private var routes: [String: Result<Data, Error>] = [:]
    private var calls: [String: Int] = [:]
    /// Pausa cada respuesta para probar llamadas simultáneas.
    var delay: Duration?

    func set(_ path: String, data: Data) { lock.withLock { routes[path] = .success(data) } }
    func set(_ path: String, error: Error) { lock.withLock { routes[path] = .failure(error) } }
    func callCount(_ path: String) -> Int { lock.withLock { calls[path] ?? 0 } }

    func send<R: Decodable>(_ e: Endpoint<R>) async throws -> R {
        let route = lock.withLock { () -> Result<Data, Error>? in
            calls[e.path, default: 0] += 1
            return routes[e.path]
        }
        if let delay { try await Task.sleep(for: delay) }
        guard let route else { throw APIError.server }
        return try JSONDecoder.sellio.decode(R.self, from: route.get())
    }
}

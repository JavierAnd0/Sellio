import Foundation
@testable import Sellio

private final class BundleToken {}

/// Contenido crudo de un fixture de `docs/api/mobile-v1/fixtures` (copiado al bundle de tests por project.yml).
func fixture(_ name: String) throws -> Data {
    let bundle = Bundle(for: BundleToken.self)
    guard let url = bundle.url(forResource: name, withExtension: "json", subdirectory: "fixtures") else {
        throw FixtureError.missing(name)
    }
    return try Data(contentsOf: url)
}

enum FixtureError: Error { case missing(String) }

/// Respuesta falsa de red, por sesión (los tests corren en paralelo, así que no hay estado global compartido).
final class StubURLProtocol: URLProtocol {
    struct Stub {
        var status: Int
        var body: Data
        var error: URLError?
    }

    private static let lock = NSLock()
    nonisolated(unsafe) private static var stubs: [String: Stub] = [:]
    nonisolated(unsafe) private static var recorded: [String: [URLRequest]] = [:]
    nonisolated(unsafe) private static var bodies: [String: [Data]] = [:]

    static let headerName = "X-Stub-ID"

    static func register(_ stub: Stub, id: String) {
        lock.lock(); defer { lock.unlock() }
        stubs[id] = stub
    }

    static func requests(id: String) -> [URLRequest] {
        lock.lock(); defer { lock.unlock() }
        return recorded[id] ?? []
    }

    static func bodies(id: String) -> [Data] {
        lock.lock(); defer { lock.unlock() }
        return bodies[id] ?? []
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        let id = request.value(forHTTPHeaderField: Self.headerName) ?? ""
        var body = request.httpBody ?? Data()
        if body.isEmpty, let stream = request.httpBodyStream {
            stream.open()
            let size = 4096
            let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: size)
            defer { buffer.deallocate() }
            while stream.hasBytesAvailable {
                let read = stream.read(buffer, maxLength: size)
                if read <= 0 { break }
                body.append(buffer, count: read)
            }
            stream.close()
        }
        Self.lock.lock()
        let stub = Self.stubs[id]
        Self.recorded[id, default: []].append(request)
        Self.bodies[id, default: []].append(body)
        Self.lock.unlock()

        guard let stub else {
            client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }
        if let error = stub.error {
            client?.urlProtocol(self, didFailWithError: error)
            return
        }
        let response = HTTPURLResponse(
            url: request.url!, statusCode: stub.status, httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "application/json"]
        )!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: stub.body)
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

struct StubbedSession {
    let session: URLSession
    let id: String

    var requests: [URLRequest] { StubURLProtocol.requests(id: id) }
    var bodies: [Data] { StubURLProtocol.bodies(id: id) }
}

extension URLSession {
    /// Sesión que siempre responde `status` con `body` (o falla con `error`) sin tocar la red.
    static func stubbed(status: Int, body: Data = Data(), error: URLError? = nil) -> StubbedSession {
        let id = UUID().uuidString
        StubURLProtocol.register(.init(status: status, body: body, error: error), id: id)
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubURLProtocol.self]
        config.httpAdditionalHeaders = [StubURLProtocol.headerName: id]
        return StubbedSession(session: URLSession(configuration: config), id: id)
    }

    static func stub(status: Int, body: Data = Data()) -> URLSession {
        stubbed(status: status, body: body).session
    }

    static func stub(status: Int, json: String) -> URLSession {
        stub(status: status, body: Data(json.utf8))
    }
}

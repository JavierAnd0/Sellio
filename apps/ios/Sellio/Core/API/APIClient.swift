import Foundation
import os

protocol APIClientProtocol: Sendable {
    func send<R: Decodable>(_ e: Endpoint<R>) async throws -> R
}

/// Cliente de la API móvil. Pide el token a `tokenProvider` en cada request (así `supabase-swift`
/// lo refresca solo) y avisa a `onUnauthorized` si la API igual responde 401.
// @unchecked: todas las propiedades son `let` inmutables; `onUnauthorized` está aislada a MainActor.
final class APIClient: APIClientProtocol, @unchecked Sendable {
    private let baseURL: URL
    private let tokenProvider: @Sendable () async throws -> String
    private let onUnauthorized: @MainActor () -> Void
    private let session: URLSession

    init(
        baseURL: URL,
        tokenProvider: @escaping @Sendable () async throws -> String,
        onUnauthorized: @escaping @MainActor () -> Void,
        session: URLSession = .shared
    ) {
        self.baseURL = baseURL
        self.tokenProvider = tokenProvider
        self.onUnauthorized = onUnauthorized
        self.session = session
    }

    func send<R: Decodable>(_ e: Endpoint<R>) async throws -> R {
        guard let url = URL(string: baseURL.absoluteString + e.path) else { throw APIError.server }
        var request = URLRequest(url: url)
        request.httpMethod = e.method
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        if e.authenticated {
            let token: String
            do {
                token = try await tokenProvider()
            } catch is CancellationError {
                throw CancellationError()
            } catch TokenError.noSession, TokenError.rejected {
                await onUnauthorized()
                throw APIError.unauthorized
            } catch {
                // Sin red o fallo del servidor de auth al refrescar: no es una sesión inválida, no se cierra.
                throw APIError.network
            }
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        if let raw = e.rawBody {
            request.httpBody = raw.data
            request.setValue(raw.contentType, forHTTPHeaderField: "Content-Type")
        } else if let body = e.body {
            request.httpBody = try JSONEncoder.sellio.encode(AnyEncodable(body))
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch is CancellationError {
            throw CancellationError()
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch {
            throw APIError.network
        }

        guard let http = response as? HTTPURLResponse else { throw APIError.server }

        if http.statusCode == 401 {
            await onUnauthorized()
            // Siempre el error canónico: `isUnauthorized` no debe depender del `code` que mande el cuerpo.
            throw APIError.unauthorized
        }

        guard (200..<300).contains(http.statusCode) else {
            throw (try? JSONDecoder.sellio.decode(APIErrorEnvelope.self, from: data).error) ?? APIError.server
        }

        if data.isEmpty, R.self == EmptyResponse.self {
            if let empty = EmptyResponse() as? R { return empty }
        }
        do {
            return try JSONDecoder.sellio.decode(R.self, from: data)
        } catch {
            Self.logger.error("No se pudo decodificar \(R.self, privacy: .public): \(String(describing: error), privacy: .public)")
            throw APIError.server
        }
    }

    private static let logger = Logger(subsystem: "co.sellio.app", category: "APIClient")
}

/// Por qué no hay token. `APIClient` solo cierra la sesión con `.noSession` y `.rejected`.
enum TokenError: Error {
    /// No hay sesión guardada.
    case noSession
    /// El servidor de auth rechazó el refresco (token inválido o revocado).
    case rejected
    /// Falla de red o del servidor al refrescar: la sesión puede seguir siendo válida.
    case transport(Error)
}

private struct AnyEncodable: Encodable {
    let value: any Encodable
    init(_ value: any Encodable) { self.value = value }
    func encode(to encoder: Encoder) throws { try value.encode(to: encoder) }
}

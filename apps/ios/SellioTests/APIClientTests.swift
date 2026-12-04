import Foundation
import Testing
@testable import Sellio

@Suite struct APIClientTests {
    let url = URL(string: "https://example.test/api/mobile/v1")!

    private func makeClient(
        _ stub: StubbedSession,
        token: @escaping @Sendable () async throws -> String = { "t" },
        onUnauthorized: @escaping @MainActor () -> Void = {}
    ) -> APIClient {
        APIClient(baseURL: url, tokenProvider: token, onUnauthorized: onUnauthorized, session: stub.session)
    }

    @Test func signsOutOn401() async throws {
        var called = false
        let client = APIClient(
            baseURL: url, tokenProvider: { "t" }, onUnauthorized: { called = true },
            session: .stub(status: 401, json: #"{"error":{"code":"unauthorized","message":"Tu sesión venció. Ingresa de nuevo."}}"#)
        )
        await #expect(throws: APIError.self) { try await client.send(.me) }
        #expect(called)
    }

    @Test func surfacesServerErrorMessage() async throws {
        let stub = URLSession.stubbed(
            status: 402,
            body: Data(#"{"error":{"code":"trial_expired","message":"Tu prueba gratuita terminó."}}"#.utf8)
        )
        var called = false
        let client = makeClient(stub, onUnauthorized: { called = true })
        do {
            _ = try await client.send(.cards)
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error.code == "trial_expired")
            #expect(error.message == "Tu prueba gratuita terminó.")
            #expect(error.field == nil)
        }
        #expect(!called)
    }

    @Test func keepsFieldOfValidationError() async throws {
        let stub = URLSession.stubbed(
            status: 422,
            body: Data(#"{"error":{"code":"invalid_input","message":"Mínimo 8 caracteres","field":"password"}}"#.utf8)
        )
        let client = makeClient(stub)
        do {
            _ = try await client.send(.register(RegisterInput(email: "a@b.co", password: "x", fullName: "Ana", businessName: nil)))
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error.field == "password")
            #expect(error.message == "Mínimo 8 caracteres")
        }
    }

    @Test func sendsBearerTokenAndDecodesResponse() async throws {
        let stub = URLSession.stubbed(status: 200, body: try fixture("me"))
        let client = makeClient(stub, token: { "abc123" })
        let me = try await client.send(.me)
        #expect(me.org.name == "Café Aurora")
        let request = try #require(stub.requests.first)
        #expect(request.url?.absoluteString == "https://example.test/api/mobile/v1/me")
        #expect(request.httpMethod == "GET")
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer abc123")
    }

    @Test func registerDoesNotAskForToken() async throws {
        let stub = URLSession.stubbed(status: 201, body: Data(#"{"needsVerification":true,"email":"a@b.co"}"#.utf8))
        let client = makeClient(stub, token: { throw URLError(.userAuthenticationRequired) })
        let result = try await client.send(.register(RegisterInput(email: "a@b.co", password: "Abcdefg1", fullName: "Ana", businessName: "Café")))
        #expect(result.needsVerification)
        let request = try #require(stub.requests.first)
        #expect(request.httpMethod == "POST")
        #expect(request.value(forHTTPHeaderField: "Authorization") == nil)
        #expect(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
        let body = try #require(try JSONSerialization.jsonObject(with: stub.bodies[0]) as? [String: Any])
        #expect(body["fullName"] as? String == "Ana")
        #expect(body["businessName"] as? String == "Café")
    }

    @Test func noSessionIsUnauthorized() async throws {
        var called = false
        let stub = URLSession.stubbed(status: 200)
        let client = makeClient(stub, token: { throw TokenError.noSession }, onUnauthorized: { called = true })
        do {
            _ = try await client.send(.me)
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error.isUnauthorized)
        }
        #expect(called)
        #expect(stub.requests.isEmpty)
    }

    @Test func rejectedRefreshIsUnauthorized() async throws {
        var called = false
        let client = makeClient(URLSession.stubbed(status: 200), token: { throw TokenError.rejected }, onUnauthorized: { called = true })
        await #expect(throws: APIError.self) { try await client.send(.me) }
        #expect(called)
    }

    @Test func offlineDuringTokenRefreshIsNetworkErrorAndKeepsSession() async throws {
        var called = false
        let stub = URLSession.stubbed(status: 200)
        let client = makeClient(
            stub, token: { throw TokenError.transport(URLError(.notConnectedToInternet)) }, onUnauthorized: { called = true }
        )
        do {
            _ = try await client.send(.me)
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error == APIError.network)
        }
        #expect(!called)
        #expect(stub.requests.isEmpty)

        let bare = makeClient(stub, token: { throw URLError(.notConnectedToInternet) }, onUnauthorized: { called = true })
        await #expect(throws: APIError.self) { try await bare.send(.me) }
        #expect(!called)
    }

    @Test func http401IsCanonicalUnauthorizedWhateverTheBody() async throws {
        var called = false
        let stub = URLSession.stubbed(status: 401, body: Data(#"{"error":{"code":"weird","message":"otra cosa"}}"#.utf8))
        let client = makeClient(stub, onUnauthorized: { called = true })
        do {
            _ = try await client.send(.me)
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error.isUnauthorized)
            #expect(error == APIError.unauthorized)
        }
        #expect(called)
    }

    @Test func mapsTransportFailureToNetworkError() async throws {
        let stub = URLSession.stubbed(status: 0, error: URLError(.notConnectedToInternet))
        let client = makeClient(stub)
        do {
            _ = try await client.send(.me)
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error.code == "network")
            #expect(!error.message.isEmpty)
        }
    }

    @Test func nonJsonServerFailureGetsGenericMessage() async throws {
        let stub = URLSession.stubbed(status: 502, body: Data("<html>Bad gateway</html>".utf8))
        let client = makeClient(stub)
        do {
            _ = try await client.send(.me)
            Issue.record("Debió lanzar")
        } catch let error as APIError {
            #expect(error.code == "server_error")
            #expect(!error.message.contains("html"))
        }
    }

    @Test func acceptsEmptyBodyOn204() async throws {
        let stub = URLSession.stubbed(status: 204)
        let client = makeClient(stub)
        _ = try await client.send(.deleteAccount(confirmName: "Café Aurora"))
        let request = try #require(stub.requests.first)
        #expect(request.httpMethod == "DELETE")
        let body = try #require(try JSONSerialization.jsonObject(with: stub.bodies[0]) as? [String: Any])
        #expect(body["confirmName"] as? String == "Café Aurora")
    }

    @Test func updateCardPatchesToCardPath() async throws {
        let stub = URLSession.stubbed(status: 200, body: try fixture("card"))
        let client = makeClient(stub)
        let input = CardInput(
            name: "Tarjeta de cafés", description: nil, pointsPerCheckin: 1, pointsForReward: 10,
            rewardDescription: "Un café gratis", maxMembers: nil, design: .object(["template": .string("classic")])
        )
        let card = try await client.send(.updateCard(id: "e3c1a7d4-92b0-4f6e-8a15-6d0b4c2f7a98", input))
        #expect(card.name == "Tarjeta de cafés")
        let request = try #require(stub.requests.first)
        #expect(request.httpMethod == "PATCH")
        #expect(request.url?.path == "/api/mobile/v1/cards/e3c1a7d4-92b0-4f6e-8a15-6d0b4c2f7a98")
    }
}

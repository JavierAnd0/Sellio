import Foundation

/// Descripción de una ruta de `/api/mobile/v1`. `Response` es lo que devuelve (decodificado por `APIClient`).
struct Endpoint<Response: Decodable> {
    let method: String
    let path: String
    let body: (any Encodable)?
    /// `false` solo para rutas públicas (registro): no se pide ni se envía token.
    let authenticated: Bool

    init(method: String, path: String, body: (any Encodable)? = nil, authenticated: Bool = true) {
        self.method = method
        self.path = path
        self.body = body
        self.authenticated = authenticated
    }
}

/// Respuesta sin cuerpo (204).
struct EmptyResponse: Decodable, Equatable {
    init() {}
    init(from decoder: Decoder) throws {}
}

extension Endpoint where Response == Me {
    static var me: Endpoint<Me> { Endpoint(method: "GET", path: "/me") }
}

extension Endpoint where Response == RegisterResponse {
    static func register(_ input: RegisterInput) -> Endpoint<RegisterResponse> {
        Endpoint(method: "POST", path: "/register", body: input, authenticated: false)
    }
}

extension Endpoint where Response == Catalog {
    static var catalog: Endpoint<Catalog> { Endpoint(method: "GET", path: "/catalog") }
}

extension Endpoint where Response == CardList {
    static var cards: Endpoint<CardList> { Endpoint(method: "GET", path: "/cards") }
}

extension Endpoint where Response == Card {
    static func card(id: String) -> Endpoint<Card> {
        Endpoint(method: "GET", path: "/cards/\(id)")
    }

    static func createCard(_ input: CardInput) -> Endpoint<Card> {
        Endpoint(method: "POST", path: "/cards", body: input)
    }

    static func updateCard(id: String, _ input: CardInput) -> Endpoint<Card> {
        Endpoint(method: "PATCH", path: "/cards/\(id)", body: input)
    }
}

extension Endpoint where Response == HomeData {
    static var home: Endpoint<HomeData> { Endpoint(method: "GET", path: "/home") }
}

extension Endpoint where Response == AnalyticsSummary {
    static var analytics: Endpoint<AnalyticsSummary> { Endpoint(method: "GET", path: "/analytics") }
}

extension Endpoint where Response == BillingSummary {
    /// Activa el plan comprado con StoreKit 2 (`Transaction.jsonRepresentation` como JWS).
    static func billingApple(signedTransaction: String) -> Endpoint<BillingSummary> {
        Endpoint(method: "POST", path: "/billing/apple", body: SignedTransactionBody(signedTransaction: signedTransaction))
    }
}

extension Endpoint where Response == EmptyResponse {
    static func deleteAccount(confirmName: String) -> Endpoint<EmptyResponse> {
        Endpoint(method: "DELETE", path: "/account", body: ConfirmNameBody(confirmName: confirmName))
    }
}

private struct SignedTransactionBody: Encodable { let signedTransaction: String }
private struct ConfirmNameBody: Encodable { let confirmName: String }

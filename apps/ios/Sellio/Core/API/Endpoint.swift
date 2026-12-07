import Foundation

/// Descripción de una ruta de `/api/mobile/v1`. `Response` es lo que devuelve (decodificado por `APIClient`).
struct Endpoint<Response: Decodable> {
    let method: String
    let path: String
    let body: (any Encodable)?
    /// Cuerpo ya armado (p. ej. multipart). Si está, se manda tal cual en vez de `body`.
    let rawBody: RawBody?
    /// `false` solo para rutas públicas (registro): no se pide ni se envía token.
    let authenticated: Bool

    init(method: String, path: String, body: (any Encodable)? = nil, rawBody: RawBody? = nil, authenticated: Bool = true) {
        self.method = method
        self.path = path
        self.body = body
        self.rawBody = rawBody
        self.authenticated = authenticated
    }
}

/// Bytes y `Content-Type` de un cuerpo que no es JSON.
struct RawBody: Sendable, Equatable {
    let data: Data
    let contentType: String

    /// `multipart/form-data` con un solo archivo.
    static func multipart(field: String, filename: String, mimeType: String, data: Data, boundary: String = "sellio-\(UUID().uuidString)") -> RawBody {
        var body = Data()
        body.append(Data("--\(boundary)\r\n".utf8))
        body.append(Data("Content-Disposition: form-data; name=\"\(field)\"; filename=\"\(filename)\"\r\n".utf8))
        body.append(Data("Content-Type: \(mimeType)\r\n\r\n".utf8))
        body.append(data)
        body.append(Data("\r\n--\(boundary)--\r\n".utf8))
        return RawBody(data: body, contentType: "multipart/form-data; boundary=\(boundary)")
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

extension Endpoint where Response == DeleteCardResponse {
    static func deleteCard(id: String) -> Endpoint<DeleteCardResponse> {
        Endpoint(method: "DELETE", path: "/cards/\(id)")
    }
}

extension Endpoint where Response == StampImageUpload {
    /// Sello propio (Elite): PNG, JPEG o WebP de máximo 1 MB.
    static func uploadStampImage(_ data: Data, mimeType: String, filename: String) -> Endpoint<StampImageUpload> {
        Endpoint(
            method: "POST", path: "/cards/stamp-image",
            rawBody: .multipart(field: "image", filename: filename, mimeType: mimeType, data: data)
        )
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
    /// Igual que "Eliminar tarjeta" de la web: si ya tuvo clientes se desactiva; si no, se borra. 204.
    static func deleteAccount(confirmName: String) -> Endpoint<EmptyResponse> {
        Endpoint(method: "DELETE", path: "/account", body: ConfirmNameBody(confirmName: confirmName))
    }
}

/// Respuesta de `POST /cards/stamp-image`.
struct StampImageUpload: Decodable, Equatable, Sendable { let url: String }

/// Respuesta de `DELETE /cards/{id}`: con clientes la tarjeta solo se desactiva.
struct DeleteCardResponse: Decodable, Equatable, Sendable {
    enum Result: String, Decodable, Sendable { case deleted, deactivated }
    let result: Result
}

private struct SignedTransactionBody: Encodable { let signedTransaction: String }
private struct ConfirmNameBody: Encodable { let confirmName: String }

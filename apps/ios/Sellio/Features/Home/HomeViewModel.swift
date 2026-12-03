import Foundation
import Observation

/// Mensaje cuando la falla no trae uno de la API (sin conexión, respuesta ilegible…).
let loadFailureMessage = "No pudimos cargar los datos. Revisa tu conexión e inténtalo de nuevo."

@MainActor
@Observable
final class HomeViewModel {
    enum Phase: Equatable {
        case loading
        case loaded(HomeData)
        case failed(String)
    }

    private(set) var phase: Phase = .loading
    /// `nil` si no se pudo saber (no se muestra el estado vacío en ese caso).
    private(set) var hasCards: Bool?
    /// Aviso cuando una recarga falló pero seguimos mostrando los datos anteriores.
    private(set) var refreshError: String?

    @ObservationIgnored private let api: APIClientProtocol
    @ObservationIgnored private var isLoading = false

    init(api: APIClientProtocol) { self.api = api }

    func load() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }

        async let cards: CardList? = try? api.send(.cards)
        do {
            let home = try await api.send(.home)
            phase = .loaded(home)
            refreshError = nil
        } catch {
            let message = (error as? APIError)?.message ?? loadFailureMessage
            if case .loaded = phase { refreshError = message } else { phase = .failed(message) }
        }
        if let list = await cards { hasCards = !list.cards.isEmpty }
    }
}

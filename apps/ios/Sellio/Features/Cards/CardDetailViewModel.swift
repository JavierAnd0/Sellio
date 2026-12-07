import Foundation
import Observation

/// "Eliminar tarjeta" del detalle: la misma confirmación escrita de la web ("eliminar tarjeta").
@MainActor
@Observable
final class DeleteCardModel {
    /// Lo que hay que escribir para habilitar el botón (`CONFIRM_PHRASE` de la web).
    static let confirmPhrase = "eliminar tarjeta"

    enum Phase: Equatable {
        case idle
        case deleting
        case deleted
        case failed(String)
    }

    var typed = ""
    private(set) var phase: Phase = .idle

    @ObservationIgnored private let cards: CardsViewModel
    let card: Card

    init(card: Card, cards: CardsViewModel) {
        self.card = card
        self.cards = cards
    }

    /// Igual que la web: sin importar mayúsculas ni espacios de más.
    var isConfirmed: Bool { typed.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == Self.confirmPhrase }

    var canDelete: Bool { isConfirmed && phase != .deleting && phase != .deleted }

    /// Consecuencias que lista la web, con el número de clientes de la tarjeta.
    var consequences: [String] {
        let clients = card.activeMembers == 1 ? "1 cliente" : "\(card.activeMembers) clientes"
        return [
            "\(clients) no podrán acumular puntos ni canjear recompensas",
            "Las tarjetas de tus \(clients) quedarán invalidadas",
            "Todos los datos asociados a la tarjeta serán eliminados (lista de clientes, puntos, historial)",
        ]
    }

    func delete() async {
        guard canDelete else { return }
        phase = .deleting
        switch await cards.delete(card) {
        case .success:
            phase = .deleted
        case .failure(let error) where error.code == "busy":
            // Un toque doble mientras borra no es una falla; si ya no está borrando, vuelve a poder intentarse.
            phase = cards.isDeleting ? .deleting : .idle
        case .failure(let error) where error.code == CardsViewModel.cancelled.code:
            // Cancelado sin respuesta: la hoja no se queda trabada en "Eliminando".
            phase = .idle
        case .failure(let error):
            phase = .failed(error.message)
        }
    }
}

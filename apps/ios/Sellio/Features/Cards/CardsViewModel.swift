import Foundation
import Observation

@MainActor
@Observable
final class CardsViewModel {
    enum Phase: Equatable {
        case loading
        case loaded([Card])
        case failed(String)
    }

    /// Aviso de un guardado que falló. Los de plan (límite, prueba vencida, opción bloqueada) ofrecen "Ver planes".
    struct Alert: Equatable, Identifiable {
        let title: String
        let message: String
        let showsPlansButton: Bool
        var id: String { title + message }
    }

    private(set) var phase: Phase = .loading
    private(set) var catalog: Catalog?
    private(set) var catalogError: String?
    private(set) var refreshError: String?
    private(set) var isSaving = false
    private(set) var isDeleting = false
    var alert: Alert?

    @ObservationIgnored private let api: APIClientProtocol
    @ObservationIgnored private var isLoading = false
    /// Vuelve a pedir `/me` (límites y uso del plan) cuando cambia el número de tarjetas.
    @ObservationIgnored private let refreshMe: @MainActor () async -> Void

    init(api: APIClientProtocol, refreshMe: @escaping @MainActor () async -> Void = {}) {
        self.api = api
        self.refreshMe = refreshMe
    }

    /// Tarjetas y catálogo del builder, en paralelo. Sin catálogo la lista igual se muestra.
    func load() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }

        async let catalogTask: Void = loadCatalog()
        do {
            let list = try await api.send(.cards)
            phase = .loaded(list.cards)
            refreshError = nil
        } catch {
            if !isCancellation(error) {
                let message = (error as? APIError)?.message ?? loadFailureMessage
                if case .loaded = phase { refreshError = message } else { phase = .failed(message) }
            }
        }
        await catalogTask
    }

    /// Carga el catálogo si todavía no está (el builder lo necesita).
    func loadCatalog() async {
        guard catalog == nil else { return }
        do {
            catalog = try await api.send(.catalog)
            catalogError = nil
        } catch {
            if isCancellation(error) { return }
            catalogError = (error as? APIError)?.message ?? loadFailureMessage
        }
    }

    /// Crea (`editing == nil`) o actualiza la tarjeta. Los errores de campo (422 con `field`) vuelven al builder
    /// sin aviso; el resto deja un `alert`.
    func save(draft: BuilderDraft, editing: Card?) async -> Result<Card, APIError> {
        if let (field, message) = draft.validationErrors().sorted(by: { $0.key.order < $1.key.order }).first {
            return .failure(APIError(code: "invalid_input", message: message, field: field.rawValue))
        }
        guard !isSaving else { return .failure(Self.busy) }
        isSaving = true
        defer { isSaving = false }

        do {
            let input = draft.input(catalog: catalog)
            let endpoint: Endpoint<Card> = editing.map { .updateCard(id: $0.id, input) } ?? .createCard(input)
            let saved = try await api.send(endpoint)
            upsert(saved)
            return .success(saved)
        } catch {
            let apiError = (error as? APIError) ?? (isCancellation(error) ? Self.busy : APIError.server)
            if apiError != Self.busy, !(apiError.code == "invalid_input" && apiError.field.map(isDraftField) == true) {
                alert = apiError.code == "locked_option"
                    ? Self.lockedAlert(for: apiError, change: catalog.flatMap(draft.lockedChange(in:)))
                    : Self.alert(for: apiError)
            }
            return .failure(apiError)
        }
    }

    // MARK: Eliminar

    /// Aviso cuando "Eliminar tarjeta" solo desactivó la tarjeta (ya tenía clientes).
    static let deactivatedAlert = Alert(
        title: "Tarjeta desactivada",
        message: "Si la tarjeta ya tiene clientes, se desactiva para conservar su historial. Queda en tu lista como inactiva y sigue contando para el límite de tarjetas de tu plan.",
        showsPlansButton: false
    )

    /// "Eliminar tarjeta": el servidor la desactiva si ya tuvo clientes o la borra si no. La lista se ajusta
    /// al instante (fuera, o marcada inactiva) y después se vuelven a pedir la lista y `/me`, para que el límite
    /// del plan cuente lo mismo que el servidor.
    func delete(_ card: Card) async -> Result<DeleteCardResponse.Result, APIError> {
        guard !isDeleting else { return .failure(Self.busy) }
        isDeleting = true
        let outcome: DeleteCardResponse.Result
        do {
            outcome = try await api.send(.deleteCard(id: card.id)).result
        } catch {
            isDeleting = false
            if isCancellation(error) { return .failure(Self.cancelled) }
            return .failure((error as? APIError) ?? APIError.server)
        }
        if case .loaded(var cards) = phase {
            switch outcome {
            case .deleted:
                cards.removeAll { $0.id == card.id }
            case .deactivated:
                if let index = cards.firstIndex(where: { $0.id == card.id }) { cards[index].active = false }
            }
            phase = .loaded(cards)
        }
        isDeleting = false
        if outcome == .deactivated { alert = Self.deactivatedAlert }
        await load()
        await refreshMe()
        return .success(outcome)
    }

    /// Sube el sello propio (Elite) y devuelve su URL pública.
    func uploadStampImage(_ png: Data) async -> Result<String, APIError> {
        do {
            let upload = try await api.send(.uploadStampImage(png, mimeType: "image/png", filename: "sello.png"))
            return .success(upload.url)
        } catch {
            return .failure((error as? APIError) ?? APIError.server)
        }
    }

    /// La tarjeta actual de la lista (después de editarla, la del detalle cambia).
    func card(id: String) -> Card? {
        guard case .loaded(let cards) = phase else { return nil }
        return cards.first { $0.id == id }
    }

    // MARK: Límite del plan

    enum LimitState: Equatable {
        case available
        /// Llegó al máximo de tarjetas del plan (`/me.limits.cards`).
        case reached(limit: Int)
    }

    /// `limit == nil` = sin límite. Cuenta las tarjetas de la lista: son las mismas que cuenta el servidor.
    static func limitState(cardCount: Int, limit: Int?) -> LimitState {
        guard let limit, cardCount >= limit else { return .available }
        return .reached(limit: limit)
    }

    static func limitMessage(_ limit: Int) -> String {
        "Llegaste al límite de \(limit) \(limit == 1 ? "tarjeta" : "tarjetas") de tu plan. Mejora tu plan para crear más."
    }

    private func upsert(_ card: Card) {
        guard case .loaded(var cards) = phase else {
            phase = .loaded([card])
            return
        }
        if let index = cards.firstIndex(where: { $0.id == card.id }) {
            cards[index] = card
        } else {
            cards.append(card)
        }
        phase = .loaded(cards)
    }

    private func isDraftField(_ name: String) -> Bool { BuilderDraft.Field(rawValue: name) != nil }

    private static let planCodes: Set<String> = ["plan_limit", "trial_expired", "locked_option"]

    /// Igual que al tocar una opción con candado: "Disponible en el plan X" si el catálogo dice cuál es;
    /// si no, el mensaje del servidor con un título neutro. Siempre ofrece "Ver planes".
    static func lockedAlert(for error: APIError, change: LockedChoice?) -> Alert {
        let title = change.map { "Disponible en el plan \(planName(for: $0.tier))" } ?? "Opción no disponible en tu plan"
        return Alert(title: title, message: error.message, showsPlansButton: true)
    }

    static func alert(for error: APIError) -> Alert {
        if planCodes.contains(error.code) {
            return Alert(title: "Mejora tu plan", message: error.message, showsPlansButton: true)
        }
        return Alert(title: "No se guardó", message: error.message, showsPlansButton: false)
    }

    /// Un guardado ya en curso (o cancelado): no es una falla que haya que mostrar.
    private static let busy = APIError(code: "busy", message: "")
    /// La tarea se canceló (p. ej. se cerró la pantalla): no hubo respuesta del servidor.
    static let cancelled = APIError(code: "cancelled", message: "")
}

private extension BuilderDraft.Field {
    /// Orden en el formulario, para mostrar primero el error de más arriba.
    var order: Int { Self.allCases.firstIndex(of: self) ?? 0 }
}

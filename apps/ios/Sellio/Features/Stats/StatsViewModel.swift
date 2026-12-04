import Foundation
import Observation

@MainActor
@Observable
final class StatsViewModel {
    enum Phase: Equatable {
        case loading
        case loaded(AnalyticsSummary)
        case locked
        case failed(String)
    }

    private(set) var phase: Phase = .loading
    private(set) var refreshError: String?

    @ObservationIgnored private let api: APIClientProtocol
    @ObservationIgnored private var isLoading = false

    init(api: APIClientProtocol) { self.api = api }

    func load() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            phase = .loaded(try await api.send(.analytics))
            refreshError = nil
        } catch let error as APIError where error.code == "plan_required" {
            phase = .locked
        } catch {
            if isCancellation(error) { return }
            let message = (error as? APIError)?.message ?? loadFailureMessage
            if case .loaded = phase { refreshError = message } else { phase = .failed(message) }
        }
    }
}

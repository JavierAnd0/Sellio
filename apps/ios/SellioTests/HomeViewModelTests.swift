import Foundation
import Testing
@testable import Sellio

@MainActor
@Suite struct HomeViewModelTests {
    func makeAPI() throws -> ScriptedAPI {
        let api = ScriptedAPI()
        api.set("/home", data: try fixture("home"))
        api.set("/cards", data: Data(#"{"cards":[]}"#.utf8))
        return api
    }

    @Test func homeLoadsFixture() async throws {
        let model = HomeViewModel(api: try makeAPI())
        #expect(model.phase == .loading)
        await model.load()
        guard case .loaded(let home) = model.phase else { Issue.record("no cargó: \(model.phase)"); return }
        #expect(home.visitsToday == 12)
        #expect(home.recent?.count == 2)
        #expect(model.hasCards == false)
    }

    @Test func homeShowsFailureMessage() async throws {
        let api = try makeAPI()
        api.set("/home", error: APIError(code: "server_error", message: "No pudimos cargar tu inicio. Intenta de nuevo."))
        let model = HomeViewModel(api: api)
        await model.load()
        #expect(model.phase == .failed("No pudimos cargar tu inicio. Intenta de nuevo."))
    }

    @Test func homeTransportErrorUsesFriendlyMessage() async throws {
        let api = try makeAPI()
        api.set("/home", error: URLError(.notConnectedToInternet))
        let model = HomeViewModel(api: api)
        await model.load()
        #expect(model.phase == .failed("No pudimos cargar los datos. Revisa tu conexión e inténtalo de nuevo."))
    }

    @Test func concurrentLoadsMakeOneRequest() async throws {
        let api = try makeAPI()
        api.delay = .milliseconds(100)
        let model = HomeViewModel(api: api)
        async let a: Void = model.load()
        async let b: Void = model.load()
        _ = await (a, b)
        #expect(api.callCount("/home") == 1)
    }

    @Test func refreshKeepsOldDataWhileLoading() async throws {
        let api = try makeAPI()
        let model = HomeViewModel(api: api)
        await model.load()
        api.delay = .milliseconds(100)
        let task = Task { await model.load() }
        try await Task.sleep(for: .milliseconds(30))
        guard case .loaded = model.phase else { Issue.record("volvió al spinner: \(model.phase)"); return }
        await task.value
        #expect(api.callCount("/home") == 2)
    }

    @Test func failedRefreshKeepsOldData() async throws {
        let api = try makeAPI()
        let model = HomeViewModel(api: api)
        await model.load()
        api.set("/home", error: APIError.network)
        await model.load()
        guard case .loaded = model.phase else { Issue.record("perdió los datos: \(model.phase)"); return }
        #expect(model.refreshError == APIError.network.message)
    }

    @Test func unknownCardCountWhenCardsRequestFails() async throws {
        let api = try makeAPI()
        api.set("/cards", error: APIError.network)
        let model = HomeViewModel(api: api)
        await model.load()
        #expect(model.hasCards == nil)
    }

    @Test func cancelledLoadIsSilent() async throws {
        let api = try makeAPI()
        let model = HomeViewModel(api: api)
        await model.load()
        api.set("/home", error: CancellationError())
        await model.load()
        guard case .loaded = model.phase else { Issue.record("cambió la fase: \(model.phase)"); return }
        #expect(model.refreshError == nil)
        api.set("/home", error: URLError(.cancelled))
        await model.load()
        #expect(model.refreshError == nil)
    }

    @Test func cancelledFirstLoadStaysLoading() async throws {
        let api = try makeAPI()
        api.set("/home", error: URLError(.cancelled))
        let model = HomeViewModel(api: api)
        await model.load()
        #expect(model.phase == .loading)
    }

    @Test func emptyStateOnlyWhenNoCards() async throws {
        let api = try makeAPI()
        let model = HomeViewModel(api: api)
        #expect(model.showsEmptyState == false)
        await model.load()
        #expect(model.showsEmptyState == true)

        let unknown = try makeAPI()
        unknown.set("/cards", error: APIError.network)
        let m2 = HomeViewModel(api: unknown)
        await m2.load()
        #expect(m2.showsEmptyState == false)

        let some = try makeAPI()
        some.set("/cards", data: try fixture("cards"))
        let m3 = HomeViewModel(api: some)
        await m3.load()
        #expect(m3.hasCards == true)
        #expect(m3.showsEmptyState == false)
    }
}

@MainActor
@Suite struct CustomerCapBannerTests {
    private func me(plan: Plan, limit: Int?, count: Int) -> Me {
        .planStub(plan: plan, billing: .none, limits: PlanLimits(cards: 1, customers: limit), usage: PlanUsage(cards: 1, customers: count))
    }

    @Test func quietBelowEightyPercent() {
        #expect(HomeViewModel.capBanner(for: me(plan: .free, limit: 50, count: 39)) == nil)
        #expect(HomeViewModel.capBanner(for: me(plan: .elite, limit: nil, count: 9_000)) == nil)
        #expect(HomeViewModel.capBanner(for: .planStub(plan: .free, billing: .none)) == nil)
    }

    @Test func nearTheLimitUsesTheWebText() {
        #expect(HomeViewModel.capBanner(for: me(plan: .free, limit: 50, count: 40)) == .init(isOver: false, text: "Llevas 40 de 50 clientes del plan Gratis."))
        #expect(HomeViewModel.capBanner(for: me(plan: .basic, limit: 500, count: 450))?.text == "Llevas 450 de 500 clientes del plan Basic.")
    }

    @Test func atOrPastTheLimit() {
        let over = HomeViewModel.CapBanner(isOver: true, text: "Llegaste al tope: los próximos clientes nuevos no podrán inscribirse. Mejora tu plan.")
        #expect(HomeViewModel.capBanner(for: me(plan: .free, limit: 50, count: 50)) == over)
        #expect(HomeViewModel.capBanner(for: me(plan: .free, limit: 50, count: 61)) == over)
    }
}

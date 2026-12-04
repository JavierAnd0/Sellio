import Foundation
import Testing
@testable import Sellio

@MainActor
@Suite struct StatsViewModelTests {
    @Test func statsLockedOnPlanRequired() async {
        let api = ScriptedAPI()
        api.set("/analytics", error: APIError(code: "plan_required", message: "Las analíticas avanzadas son del plan Elite."))
        let model = StatsViewModel(api: api)
        await model.load()
        #expect(model.phase == .locked)
    }

    @Test func statsLoadedFromFixture() async throws {
        let api = ScriptedAPI()
        api.set("/analytics", data: try fixture("analytics"))
        let model = StatsViewModel(api: api)
        #expect(model.phase == .loading)
        await model.load()
        guard case .loaded(let stats) = model.phase else { Issue.record("no cargó: \(model.phase)"); return }
        #expect(stats.totalMembers == 148)
        #expect(stats.cardStats.count == 1)
    }

    @Test func statsShowsFailureMessage() async {
        let api = ScriptedAPI()
        api.set("/analytics", error: APIError.server)
        let model = StatsViewModel(api: api)
        await model.load()
        #expect(model.phase == .failed(APIError.server.message))
    }

    @Test func statsOtherForbiddenIsNotLocked() async {
        let api = ScriptedAPI()
        api.set("/analytics", error: APIError(code: "forbidden", message: "Tu rol no tiene acceso."))
        let model = StatsViewModel(api: api)
        await model.load()
        #expect(model.phase == .failed("Tu rol no tiene acceso."))
    }

    @Test func statsConcurrentLoadsMakeOneRequest() async throws {
        let api = ScriptedAPI()
        api.set("/analytics", data: try fixture("analytics"))
        api.delay = .milliseconds(100)
        let model = StatsViewModel(api: api)
        async let a: Void = model.load()
        async let b: Void = model.load()
        _ = await (a, b)
        #expect(api.callCount("/analytics") == 1)
    }

    @Test func statsCancelledLoadIsSilent() async throws {
        let api = ScriptedAPI()
        api.set("/analytics", data: try fixture("analytics"))
        let model = StatsViewModel(api: api)
        await model.load()
        api.set("/analytics", error: CancellationError())
        await model.load()
        guard case .loaded = model.phase else { Issue.record("cambió la fase: \(model.phase)"); return }
        #expect(model.refreshError == nil)
        let fresh = StatsViewModel(api: api)
        await fresh.load()
        #expect(fresh.phase == .loading)
    }

    @Test func labelIndicesForHoursUseServerLabels() {
        let hours = (0..<24).map { $0 % 6 == 0 ? "\($0)h" : "" }
        #expect(StatsChartSection.labelIndices(for: hours) == [0, 6, 12, 18])
    }

    @Test func labelIndicesThinDaysOfMonth() {
        let days = (1...30).map { String(format: "%02d", $0) }
        let ticks = StatsChartSection.labelIndices(for: days)
        #expect(ticks == [0, 5, 10, 15, 20, 25])
        #expect(StatsChartSection.labelIndices(for: []).isEmpty)
    }
}

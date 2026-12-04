import Foundation
import Testing
@testable import Sellio

extension Me {
    static func stub(role: Role = .owner, trialExpired: Bool = false) -> Me {
        let base = try! JSONDecoder.sellio.decode(Me.self, from: fixture("me"))
        return Me(
            user: base.user, org: base.org, role: role, plan: base.plan, tier: base.tier,
            trialDaysLeft: base.trialDaysLeft, trialExpired: trialExpired, billing: base.billing
        )
    }
}

@Suite struct RootRouterTests {
    @Test func loadingShowsLoading() {
        #expect(RootRouter.destination(for: .loading) == .loading)
    }

    @Test func signedOutShowsWelcomeWithNotice() {
        #expect(RootRouter.destination(for: .signedOut(notice: nil)) == .welcome(notice: nil))
        #expect(RootRouter.destination(for: .signedOut(notice: "Tu sesión venció. Ingresa de nuevo."))
            == .welcome(notice: "Tu sesión venció. Ingresa de nuevo."))
    }

    @Test func needsVerificationShowsVerify() {
        #expect(RootRouter.destination(for: .needsVerification(email: "a@b.co")) == .verify(email: "a@b.co"))
    }

    @Test func routesCashierToNotice() {
        #expect(RootRouter.destination(for: .signedIn(.stub(role: .cashier))) == .cashierNotice)
    }

    @Test func routesOwnerAndAdminToMain() {
        #expect(RootRouter.destination(for: .signedIn(.stub(role: .owner))) == .main(trialExpired: false))
        #expect(RootRouter.destination(for: .signedIn(.stub(role: .admin))) == .main(trialExpired: false))
    }

    @Test func routesExpiredTrialToMainWithFlag() {
        #expect(RootRouter.destination(for: .signedIn(.stub(trialExpired: true))) == .main(trialExpired: true))
    }
}

@MainActor
@Suite struct MainTabViewTests {
    @Test func opensOnHomeEvenWhenTheTrialEnded() {
        #expect(MainTabView.initialTab(trialExpired: true) == .home)
        #expect(MainTabView.initialTab(trialExpired: false) == .home)
    }

    @Test func trialEndedBannerIsTheFreePlanMessage() {
        #expect(MainTabView.trialBanner == PlanViewModel.trialEndedMessage)
    }
}

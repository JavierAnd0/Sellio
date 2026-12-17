import Testing
import UIKit
@testable import Sellio

@MainActor
@Suite struct SwipeBackTests {
    /// Pila de dos pantallas con el puente dentro de la segunda, como lo monta SwiftUI.
    private func stack() -> (UINavigationController, SwipeBackBridge.Controller) {
        let nav = UINavigationController(rootViewController: UIViewController())
        nav.loadViewIfNeeded()
        let screen = UIViewController()
        screen.navigationItem.hidesBackButton = true
        nav.pushViewController(screen, animated: false)
        let bridge = SwipeBackBridge.Controller()
        screen.addChild(bridge)
        bridge.didMove(toParent: screen)
        return (nav, bridge)
    }

    @Test func takesTheBackGestureAndReturnsIt() throws {
        let (nav, bridge) = stack()
        let gesture = try #require(nav.interactivePopGestureRecognizer)
        let original = gesture.delegate

        bridge.attach()
        #expect(gesture.delegate === bridge)
        #expect(gesture.isEnabled)

        bridge.detach()
        #expect(gesture.delegate === original)
    }

    @Test func swipesBackWithoutChanges() throws {
        let (nav, bridge) = stack()
        bridge.attach()
        var blocked = false
        bridge.onBlocked = { blocked = true }

        let gesture = try #require(nav.interactivePopGestureRecognizer)
        #expect(bridge.gestureRecognizerShouldBegin(gesture))
        #expect(!blocked)
    }

    @Test func asksBeforeLeavingWithChanges() throws {
        let (nav, bridge) = stack()
        bridge.attach()
        bridge.isEnabled = false
        var blocked = false
        bridge.onBlocked = { blocked = true }

        let gesture = try #require(nav.interactivePopGestureRecognizer)
        #expect(!bridge.gestureRecognizerShouldBegin(gesture))
        #expect(blocked)
    }

    @Test func doesNothingAtTheRootOfTheStack() throws {
        let nav = UINavigationController(rootViewController: UIViewController())
        nav.loadViewIfNeeded()
        let bridge = SwipeBackBridge.Controller()
        nav.viewControllers[0].addChild(bridge)
        bridge.didMove(toParent: nav.viewControllers[0])
        bridge.attach()
        var blocked = false
        bridge.onBlocked = { blocked = true }

        let gesture = try #require(nav.interactivePopGestureRecognizer)
        #expect(!bridge.gestureRecognizerShouldBegin(gesture))
        #expect(!blocked)
    }
}

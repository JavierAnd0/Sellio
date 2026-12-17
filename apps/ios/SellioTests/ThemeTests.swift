import Testing
import UIKit
@testable import Sellio

@Suite struct ThemeTests {
    @Test(arguments: ["Syne-ExtraBold", "Syne-Bold", "SpaceGrotesk-Light_Regular", "SpaceGrotesk-Light_Medium", "SpaceGrotesk-Light_Bold"])
    func fontRegisters(postScriptName: String) {
        #expect(UIFont(name: postScriptName, size: 17) != nil)
    }

    @Test func themeFontNamesAreRegistered() {
        for name in Theme.registeredFontNames {
            #expect(UIFont(name: name, size: 17) != nil, "Falta registrar \(name)")
        }
    }

    @Test func radiiMatchDesignSystem() {
        #expect(Theme.Radius.input == 10)
        #expect(Theme.Radius.md == 14)
        #expect(Theme.Radius.card == 20)
        #expect(Theme.Radius.sheet == 28)
    }

    @Test func displayTitlesScaleWithDynamicType() {
        #expect(Theme.displayStyle(for: 38) == .largeTitle)
        #expect(Theme.displayStyle(for: 32) == .title)
        #expect(Theme.displayStyle(for: 28) == .title)
        #expect(Theme.displayStyle(for: 26) == .title2)
        #expect(Theme.displayStyle(for: 22) == .title2)
        #expect(Theme.displayStyle(for: 20) == .title3)
        #expect(Theme.displayStyle(for: 18) == .headline)
    }

    @Test func kpiFormatsNumbersWithColombianLocale() {
        #expect(KpiTile.format(nil) == "—")
        #expect(KpiTile.format(0) == "0")
        #expect(KpiTile.format(1234) == "1.234")
    }
}

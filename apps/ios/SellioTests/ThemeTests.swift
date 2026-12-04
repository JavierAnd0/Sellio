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

    @Test func kpiFormatsNumbersWithColombianLocale() {
        #expect(KpiTile.format(nil) == "—")
        #expect(KpiTile.format(0) == "0")
        #expect(KpiTile.format(1234) == "1.234")
    }
}

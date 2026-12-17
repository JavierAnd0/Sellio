import XCTest

/// Pruebas de UI en el simulador. Abren pantallas sueltas de la app (`UITestHarness`, solo Debug),
/// sin sesión ni servidor.
final class AccessibilityUITests: XCTestCase {
    private let welcomeTitle = "Tu tarjeta de puntos, desde el bolsillo"

    override func setUp() {
        continueAfterFailure = false
    }

    private func launch(_ screen: String, contentSize: String? = nil) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment["SELLIO_UI_TEST"] = "1"
        app.launchEnvironment["SELLIO_UI_TEST_SCREEN"] = screen
        if let contentSize {
            app.launchArguments += ["-UIPreferredContentSizeCategoryName", contentSize]
        }
        app.launch()
        return app
    }

    // MARK: Enlaces legales

    /// El registro enlaza los términos: al tocarlos se abre la página en Safari.
    func testRegisterTermsLinkOpensTheTermsPage() {
        let app = launch("welcome")
        let create = app.buttons["Crear cuenta"]
        XCTAssertTrue(create.waitForExistence(timeout: 10))
        create.tap()

        let terms = app.links["Términos"]
        XCTAssertTrue(terms.waitForExistence(timeout: 10), "El registro no muestra el enlace a los términos")
        if !terms.isHittable { app.swipeUp() }
        terms.tap()

        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 20), "Tocar «Términos» no abrió el navegador")
        // La página es /terms de la web (en las pruebas, http://localhost:3000/terms).
        let address = safari.descendants(matching: .any).matching(identifier: "URL").firstMatch
        if address.waitForExistence(timeout: 10), let value = address.value as? String, !value.isEmpty {
            XCTAssertTrue(value.contains("localhost"), "Safari abrió «\(value)» en vez de la web de Sellio")
        }
    }

    // MARK: Texto grande

    /// Con el texto más grande del sistema, el título de la bienvenida crece y no se sale de la pantalla.
    func testWelcomeTitleGrowsWithLargerText() {
        var app = launch("welcome", contentSize: "UICTContentSizeCategoryL")
        var title = app.staticTexts[welcomeTitle]
        XCTAssertTrue(title.waitForExistence(timeout: 10))
        let normal = title.frame
        app.terminate()

        app = launch("welcome", contentSize: "UICTContentSizeCategoryAccessibilityXL")
        title = app.staticTexts[welcomeTitle]
        XCTAssertTrue(title.waitForExistence(timeout: 10))
        let large = title.frame
        let window = app.windows.firstMatch.frame

        XCTAssertGreaterThan(large.height, normal.height * 1.3, "El título no creció con el texto grande")
        XCTAssertLessThanOrEqual(large.maxX, window.maxX + 1, "El título se sale por la derecha")
        XCTAssertGreaterThanOrEqual(large.minX, window.minX - 1, "El título se sale por la izquierda")
    }

    // MARK: Gesto de volver

    /// En el editor de tarjetas sin cambios, deslizar desde el borde izquierdo vuelve a la pantalla anterior.
    func testSwipeFromEdgeLeavesTheCardEditor() {
        let app = launch("cardBuilder")
        let open = app.buttons["Abrir editor"]
        XCTAssertTrue(open.waitForExistence(timeout: 10))
        open.tap()

        let editor = app.navigationBars["Nueva tarjeta"]
        XCTAssertTrue(editor.waitForExistence(timeout: 10), "No se abrió el editor")

        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.5))
        let end = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5))
        start.press(forDuration: 0.05, thenDragTo: end)

        XCTAssertTrue(open.waitForExistence(timeout: 5), "Deslizar desde el borde no volvió a la pantalla anterior")
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: editor)
        wait(for: [gone], timeout: 5)
    }
}

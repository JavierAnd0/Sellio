import SwiftUI
import UIKit

extension View {
    /// Devuelve el gesto de deslizar desde el borde izquierdo para volver a una pantalla que oculta el botón
    /// Atrás del sistema (`navigationBarBackButtonHidden`): SwiftUI apaga el gesto junto con el botón.
    ///
    /// Con `isEnabled` en `false` el gesto no navega y llama a `onBlocked`, para que la pantalla pregunte
    /// antes de salir (por ejemplo, si hay cambios sin guardar).
    func swipeBack(isEnabled: Bool, onBlocked: @escaping () -> Void = {}) -> some View {
        background(SwipeBackBridge(isEnabled: isEnabled, onBlocked: onBlocked).frame(width: 0, height: 0))
    }
}

/// Toma el `interactivePopGestureRecognizer` del `UINavigationController` mientras la pantalla está visible
/// y lo devuelve al salir.
struct SwipeBackBridge: UIViewControllerRepresentable {
    var isEnabled: Bool
    var onBlocked: () -> Void

    func makeUIViewController(context: Context) -> Controller {
        let controller = Controller()
        controller.isEnabled = isEnabled
        controller.onBlocked = onBlocked
        return controller
    }

    func updateUIViewController(_ controller: Controller, context: Context) {
        controller.isEnabled = isEnabled
        controller.onBlocked = onBlocked
    }

    final class Controller: UIViewController, UIGestureRecognizerDelegate {
        var isEnabled = true
        var onBlocked: () -> Void = {}

        private weak var gesture: UIGestureRecognizer?
        private weak var previousDelegate: UIGestureRecognizerDelegate?

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            attach()
        }

        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            detach()
        }

        /// Se vuelve el delegado del gesto de volver del `UINavigationController` que contiene la pantalla.
        func attach() {
            guard let gesture = navigationController?.interactivePopGestureRecognizer else { return }
            if gesture.delegate !== self {
                previousDelegate = gesture.delegate
                gesture.delegate = self
            }
            gesture.isEnabled = true
            self.gesture = gesture
        }

        /// Devuelve el gesto a su delegado anterior (lo usan las demás pantallas de la pila).
        func detach() {
            guard let gesture, gesture.delegate === self else { return }
            gesture.delegate = previousDelegate
            self.gesture = nil
        }

        func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
            // En la raíz de la pila no hay a dónde volver.
            guard (navigationController?.viewControllers.count ?? 0) > 1 else { return false }
            guard isEnabled else {
                onBlocked()
                return false
            }
            return true
        }
    }
}

import SwiftUI

/// Los cajeros no usan la app: la caja sigue en la web del local.
struct CashierNoticeView: View {
    let session: SessionStore

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            VStack(spacing: 24) {
                Spacer()
                SellioLogo(size: .medium)
                EmptyState(
                    title: "Esta app es para dueños y administradores",
                    message: "La caja sigue en app.sellio.co desde el navegador del local."
                )
                Spacer()
                PrimaryButton(title: "Cerrar sesión") {
                    Task { await session.signOut(notice: nil) }
                }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 16)
        }
    }
}

#if DEBUG
#Preview {
    CashierNoticeView(session: PreviewSession.make())
        .preferredColorScheme(.dark)
}
#endif

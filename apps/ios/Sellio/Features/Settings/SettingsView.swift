import SwiftUI

/// Ajustes (desde el engranaje de Inicio): datos de la cuenta, cerrar sesión y borrar la cuenta.
struct SettingsView: View {
    let me: Me
    let session: SessionStore
    let api: APIClientProtocol
    @Environment(\.dismiss) private var dismiss

    static let deletedNotice = "Tu cuenta fue borrada."

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        VStack(spacing: 0) {
                            row("Nombre", me.user.fullName ?? "—")
                            divider
                            row("Correo", me.user.email)
                            divider
                            row("Negocio", me.org.name)
                        }
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))

                        SecondaryButton(title: "Cerrar sesión") {
                            dismiss()
                            Task { await session.signOut(notice: nil) }
                        }

                        NavigationLink {
                            DeleteAccountView(me: me, model: DeleteAccountModel(
                                businessName: me.org.name, api: api,
                                onDeleted: { [session] in
                                    dismiss()
                                    await session.signOut(notice: Self.deletedNotice)
                                }
                            ))
                        } label: {
                            Text("Borrar mi cuenta")
                                .font(Theme.body(.body, weight: .medium))
                                .foregroundStyle(Theme.error)
                                .frame(maxWidth: .infinity, minHeight: 44)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(20)
                }
            }
            .navigationTitle("Ajustes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Listo") { dismiss() }
                        .font(Theme.body(.body, weight: .medium))
                        .foregroundStyle(Theme.coral)
                        .frame(minWidth: 44, minHeight: 44)
                }
            }
        }
        .tint(Theme.coral)
    }

    private var divider: some View {
        Rectangle().fill(Theme.surfaceRaised).frame(height: 1).padding(.leading, 16)
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(label)
                .font(Theme.body(.subheadline, weight: .medium))
                .foregroundStyle(Theme.muted)
            Spacer(minLength: 8)
            Text(value)
                .font(Theme.body(.body))
                .foregroundStyle(Theme.fg)
                .multilineTextAlignment(.trailing)
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 52)
        .accessibilityElement(children: .combine)
    }
}

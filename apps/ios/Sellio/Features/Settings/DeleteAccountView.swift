import Observation
import StoreKit
import SwiftUI

/// Confirmación y llamada de `DELETE /account`.
@MainActor
@Observable
final class DeleteAccountModel {
    let businessName: String
    var typedName = ""
    private(set) var isDeleting = false
    private(set) var errorMessage: String?

    @ObservationIgnored private let api: APIClientProtocol
    @ObservationIgnored private let onDeleted: @MainActor () async -> Void

    init(businessName: String, api: APIClientProtocol, onDeleted: @escaping @MainActor () async -> Void) {
        self.businessName = businessName
        self.api = api
        self.onDeleted = onDeleted
    }

    /// Misma regla que el servidor (`delete-account.ts`): igual al nombre del negocio, quitando espacios a los lados.
    var canDelete: Bool {
        !isDeleting && Self.trimmed(typedName) == Self.trimmed(businessName)
    }

    func delete() async {
        guard canDelete else { return }
        isDeleting = true
        errorMessage = nil
        defer { isDeleting = false }
        do {
            _ = try await api.send(.deleteAccount(confirmName: typedName))
            await onDeleted()
        } catch {
            errorMessage = (error as? APIError)?.message ?? APIError.network.message
        }
    }

    private static func trimmed(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

struct DeleteAccountView: View {
    let me: Me
    @State var model: DeleteAccountModel
    @State private var confirming = false
    @State private var showingManage = false

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text(explanation)
                        .font(Theme.body(.body))
                        .foregroundStyle(Theme.fg)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("Esto no se puede deshacer.")
                        .font(Theme.body(.body, weight: .bold))
                        .foregroundStyle(Theme.error)
                    if me.role == .owner, me.billing.managedIn == .appStore {
                        appleSubscriptionNotice
                    }
                    SellioTextField(
                        label: "Escribe «\(me.org.name)» para confirmar",
                        text: $model.typedName,
                        error: model.errorMessage
                    )
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    Button {
                        confirming = true
                    } label: {
                        ZStack {
                            Text("Borrar mi cuenta").opacity(model.isDeleting ? 0 : 1)
                            if model.isDeleting { ProgressView().tint(Theme.fg) }
                        }
                        .font(Theme.body(.headline, weight: .bold))
                        .foregroundStyle(Theme.fg)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .background(
                            Theme.error.opacity(model.canDelete || model.isDeleting ? 1 : 0.35),
                            in: RoundedRectangle(cornerRadius: Theme.Radius.md)
                        )
                    }
                    .buttonStyle(.plain)
                    .disabled(!model.canDelete)
                    .accessibilityLabel("Borrar mi cuenta")
                    .accessibilityHint(model.canDelete ? "" : "Primero escribe el nombre de tu negocio")
                }
                .padding(20)
            }
        }
        .navigationTitle("Borrar mi cuenta")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.bg, for: .navigationBar)
        .alert("¿Borrar tu cuenta?", isPresented: $confirming) {
            Button("Borrar", role: .destructive) { Task { await model.delete() } }
            Button("Cancelar", role: .cancel) {}
        } message: {
            Text("Esto no se puede deshacer.")
        }
        .manageSubscriptionsSheet(isPresented: $showingManage)
    }

    /// Qué hace el servidor según el rol (`delete-account.ts`).
    private var explanation: String {
        if me.role == .owner {
            return "Se borran tu usuario y tu negocio «\(me.org.name)», con todas sus tarjetas, sus clientes y sus puntos, aunque haya otras personas en tu equipo."
        }
        return "Se borra tu usuario y sales de «\(me.org.name)». El negocio, sus tarjetas y sus clientes siguen igual."
    }

    private var appleSubscriptionNotice: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Borrar la cuenta no cancela tu suscripción de Apple. Cancélala en Administrar suscripción.")
                .font(Theme.body(.subheadline, weight: .medium))
                .foregroundStyle(Theme.fg)
                .fixedSize(horizontal: false, vertical: true)
            SecondaryButton(title: "Administrar suscripción") { showingManage = true }
        }
        .padding(16)
        // Superficie (no elevada): el borde de SecondaryButton es `surfaceRaised` y se perdería.
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
    }
}

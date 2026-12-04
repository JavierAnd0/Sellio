import SwiftUI

// MARK: - PrimaryButton

struct PrimaryButton: View {
    let title: String
    var isLoading = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Text(title)
                    .font(Theme.body(.headline, weight: .bold))
                    .opacity(isLoading ? 0 : 1)
                if isLoading {
                    ProgressView().tint(Theme.fg)
                }
            }
            .foregroundStyle(Theme.fg)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Theme.coral, in: RoundedRectangle(cornerRadius: Theme.Radius.md))
        }
        .buttonStyle(.plain)
        .disabled(isLoading)
        .accessibilityLabel(title)
        .accessibilityValue(isLoading ? "Cargando" : "")
    }
}

// MARK: - SellioTextField

struct SellioTextField: View {
    enum Kind { case email, password, name, number }

    let label: String
    @Binding var text: String
    var error: String?
    var kind: Kind = .name
    /// Para el autorrelleno de iOS (`.username` en login, `.newPassword` en registro). Si es `nil` se usa el del tipo.
    var contentType: UITextContentType?
    var submitLabel: SubmitLabel = .done
    /// Permite que la pantalla pase el foco al siguiente campo.
    var isFocused: Binding<Bool>?
    var onSubmit: (() -> Void)?

    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(Theme.body(.subheadline, weight: .medium))
                .foregroundStyle(Theme.muted)
            field
                .font(Theme.body(.body))
                .foregroundStyle(Theme.fg)
                .tint(Theme.coral)
                .focused($focused)
                .submitLabel(submitLabel)
                .onSubmit { onSubmit?() }
                .onChange(of: focused) { _, now in
                    if isFocused?.wrappedValue != now { isFocused?.wrappedValue = now }
                }
                .onChange(of: isFocused?.wrappedValue) { _, now in
                    if let now, now != focused { focused = now }
                }
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.input))
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.input)
                        .strokeBorder(borderColor, lineWidth: 1)
                )
                .accessibilityLabel(label)
            if let error {
                Text(error)
                    .font(Theme.body(.footnote))
                    .foregroundStyle(Theme.error)
                    .accessibilityLabel("Error: \(error)")
            }
        }
    }

    /// El tipo de autorrelleno: el que pide la pantalla, o el que corresponde al tipo de campo.
    static func resolvedContentType(kind: Kind, override: UITextContentType?) -> UITextContentType? {
        if let override { return override }
        switch kind {
        case .password: return .password
        case .email: return .emailAddress
        case .name: return .name
        case .number: return nil
        }
    }

    private var borderColor: Color {
        if error != nil { return Theme.error }
        return focused ? Theme.coral : Theme.surfaceRaised
    }

    @ViewBuilder private var field: some View {
        switch kind {
        case .password:
            SecureField("", text: $text)
                .textContentType(Self.resolvedContentType(kind: kind, override: contentType))
        case .email:
            TextField("", text: $text)
                .keyboardType(.emailAddress)
                .textContentType(Self.resolvedContentType(kind: kind, override: contentType))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
        case .name:
            TextField("", text: $text)
                .textContentType(Self.resolvedContentType(kind: kind, override: contentType))
                .textInputAutocapitalization(.words)
        case .number:
            TextField("", text: $text)
                .keyboardType(.numberPad)
                .textContentType(Self.resolvedContentType(kind: kind, override: contentType))
        }
    }
}

// MARK: - KpiTile

struct KpiTile: View {
    let label: String
    /// `nil` = no se pudo calcular: se pinta "—", nunca 0.
    let value: Int?
    var sub: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(Theme.body(.footnote, weight: .medium))
                .foregroundStyle(Theme.muted)
            Text(Self.format(value))
                .font(Theme.display(32))
                .foregroundStyle(Theme.fg)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            if let sub {
                Text(sub)
                    .font(Theme.body(.caption))
                    .foregroundStyle(Theme.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .accessibilityElement(children: .combine)
        .accessibilityValue(value == nil ? "Sin dato" : Self.format(value))
    }

    static func format(_ value: Int?) -> String {
        guard let value else { return "—" }
        return value.formatted(.number.locale(Locale(identifier: "es_CO")))
    }
}

// MARK: - EmptyState

struct EmptyState: View {
    let title: String
    let message: String

    var body: some View {
        VStack(spacing: 8) {
            Text(title)
                .font(Theme.display(22))
                .foregroundStyle(Theme.fg)
                .multilineTextAlignment(.center)
            Text(message)
                .font(Theme.body(.body))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(24)
        .accessibilityElement(children: .combine)
    }
}

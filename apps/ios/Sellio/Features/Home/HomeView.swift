import SwiftUI

struct HomeView: View {
    let businessName: String
    @State var model: HomeViewModel
    var capBanner: HomeViewModel.CapBanner? = nil
    let openSettings: () -> Void
    let goToCards: () -> Void
    var seePlans: () -> Void = {}
    /// Refresca `/me` (límites y uso del plan) junto con Inicio.
    var refreshMe: () async -> Void = {}

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                content
            }
            .navigationTitle("Inicio")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(action: openSettings) {
                        Image(systemName: "gearshape")
                            .foregroundStyle(Theme.fg)
                            .frame(minWidth: 44, minHeight: 44)
                    }
                    .accessibilityLabel("Ajustes")
                }
            }
        }
        .task {
            async let me: Void = refreshMe()
            await model.load()
            await me
        }
    }

    @ViewBuilder private var content: some View {
        switch model.phase {
        case .loading:
            ProgressView().tint(Theme.coral).accessibilityLabel("Cargando")
        case .failed(let message):
            LoadFailedView(message: message) { Task { await model.load() } }
        case .loaded(let home):
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    Text("Hola, \(businessName)")
                        .font(Theme.display(26))
                        .foregroundStyle(Theme.fg)
                        .accessibilityAddTraits(.isHeader)
                    if let capBanner { capBannerView(capBanner) }
                    if let error = model.refreshError {
                        Text(error)
                            .font(Theme.body(.footnote))
                            .foregroundStyle(Theme.error)
                    }
                    if model.showsEmptyState {
                        VStack(spacing: 16) {
                            EmptyState(title: "Aún no tienes tarjetas", message: "Crea tu primera tarjeta y empieza a fidelizar clientes.")
                            PrimaryButton(title: "Crear mi primera tarjeta", action: goToCards)
                        }
                    } else {
                        kpis(home)
                        movements(home)
                    }
                }
                .padding(20)
            }
            .refreshable {
                async let me: Void = refreshMe()
                await model.load()
                await me
            }
        }
    }

    private func capBannerView(_ banner: HomeViewModel.CapBanner) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(banner.text)
                .font(Theme.body(.body, weight: .medium))
                .foregroundStyle(banner.isOver ? Theme.fg : Theme.muted)
                .fixedSize(horizontal: false, vertical: true)
            if banner.isOver {
                PrimaryButton(title: "Ver planes", action: seePlans)
            } else {
                SecondaryButton(title: "Ver planes", action: seePlans)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .overlay(
            RoundedRectangle(cornerRadius: Theme.Radius.card)
                .strokeBorder(banner.isOver ? Theme.coral : Theme.surfaceRaised, lineWidth: 1)
        )
    }

    private func kpis(_ home: HomeData) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            KpiTile(label: "Visitas hoy", value: home.visitsToday)
            KpiTile(label: "Puntos en 7 días", value: home.pointsLast7Days)
            KpiTile(label: "Clientes que volvieron en 30 días", value: home.returningLast30Days)
            KpiTile(label: "Clientes registrados", value: home.totalCustomers)
        }
    }

    @ViewBuilder private func movements(_ home: HomeData) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Movimientos recientes")
            if let recent = home.recent {
                if recent.isEmpty {
                    Text("Aún no hay movimientos.")
                        .font(Theme.body(.body)).foregroundStyle(Theme.muted)
                } else {
                    VStack(spacing: 0) {
                        ForEach(recent) { MovementRow(movement: $0) }
                    }
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
                }
            } else {
                Text("No pudimos cargar los movimientos.")
                    .font(Theme.body(.body)).foregroundStyle(Theme.muted)
            }
        }
    }
}

enum MovementFormat {
    static func points(_ value: Int) -> String {
        let n = abs(value).formatted(.number.locale(Locale(identifier: "es_CO")))
        return value < 0 ? "−\(n)" : "+\(n)"
    }

    static func relative(_ date: Date, now: Date = .now) -> String {
        let f = RelativeDateTimeFormatter()
        f.locale = Locale(identifier: "es_CO")
        f.unitsStyle = .full
        return f.localizedString(for: date, relativeTo: now)
    }

    static func customer(_ m: HomeData.Movement) -> String {
        if let name = m.customerName, !name.isEmpty { return name }
        if let phone = m.customerPhone, !phone.isEmpty { return phone }
        return "Cliente"
    }
}

private struct MovementRow: View {
    let movement: HomeData.Movement

    var body: some View {
        let undone = movement.undone == true
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(MovementFormat.customer(movement))
                    .font(Theme.body(.body, weight: .medium))
                    .foregroundStyle(Theme.fg)
                    .lineLimit(1)
                Text(detail)
                    .font(Theme.body(.footnote))
                    .foregroundStyle(Theme.muted)
            }
            Spacer(minLength: 8)
            Text(MovementFormat.points(movement.points))
                .font(Theme.body(.headline, weight: .bold))
                .foregroundStyle(movement.points < 0 ? Theme.muted : Theme.success)
        }
        .strikethrough(undone)
        .opacity(undone ? 0.45 : 1)
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
        .accessibilityValue(undone ? "Deshecho" : "")
    }

    private var detail: String {
        var parts: [String] = []
        if let reward = movement.reward, !reward.isEmpty { parts.append("Canje: \(reward)") }
        if movement.isUndo { parts.append("Ajuste") }
        parts.append(MovementFormat.relative(movement.createdAt))
        return parts.joined(separator: " · ")
    }
}

#if DEBUG
#Preview {
    HomeView(businessName: "Café Aurora", model: HomeViewModel(api: PreviewAPI()), openSettings: {}, goToCards: {})
        .preferredColorScheme(.dark)
}
#endif

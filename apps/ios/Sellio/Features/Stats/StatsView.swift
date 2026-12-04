import Charts
import SwiftUI

struct StatsView: View {
    @State var model: StatsViewModel
    let seePlans: () -> Void

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                content
            }
            .navigationTitle("Estadísticas")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Theme.bg, for: .navigationBar)
        }
        .task { await model.load() }
    }

    @ViewBuilder private var content: some View {
        switch model.phase {
        case .loading:
            ProgressView().tint(Theme.coral).accessibilityLabel("Cargando")
        case .failed(let message):
            LoadFailedView(message: message) { Task { await model.load() } }
        case .locked:
            ScrollView {
                StatsLockedView(seePlans: seePlans)
            }
            .refreshable { await model.load() }
        case .loaded(let stats):
            ScrollView {
                VStack(alignment: .leading, spacing: 28) {
                    if let error = model.refreshError {
                        Text(error).font(Theme.body(.footnote)).foregroundStyle(Theme.error)
                    }
                    kpis(stats)
                    StatsChartSection(title: "Altas por día", subtitle: "Clientes nuevos, últimos 30 días", series: stats.membersByDay)
                    StatsChartSection(title: "Actividad por hora", subtitle: "Movimientos, últimos 30 días", series: stats.txByHour)
                    StatsChartSection(title: "Actividad por día de la semana", subtitle: "Movimientos, últimos 30 días", series: stats.txByDayOfWeek)
                    sources(stats.sourceBreakdown)
                    cards(stats.cardStats)
                    cohorts(stats.cohorts)
                }
                .padding(20)
            }
            .refreshable { await model.load() }
        }
    }

    private func kpis(_ s: AnalyticsSummary) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            KpiTile(label: "Clientes con tarjeta", value: s.totalMembers)
            KpiTile(label: "Nuevos este mes", value: s.newThisMonth)
            KpiTile(label: "Visitas del mes", value: s.checkinsThisMonth)
            KpiTile(label: "Puntos entregados", value: s.pointsIssuedThisMonth)
            KpiTile(label: "Premios canjeados", value: s.redemptionsThisMonth)
            KpiTile(label: "Clientes activos", value: s.activeMembers, sub: "\(s.activityRate) % del total")
        }
    }

    private func sources(_ items: [AnalyticsSummary.Source]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Origen de los puntos")
            if items.isEmpty {
                NoDataText()
            } else {
                panel {
                    ForEach(items, id: \.key) { item in
                        row(item.label, KpiTile.format(item.value))
                    }
                }
            }
        }
    }

    private func cards(_ items: [AnalyticsSummary.CardStat]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Rendimiento por tarjeta")
            if items.isEmpty {
                NoDataText()
            } else {
                panel {
                    ForEach(items) { c in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(c.name).font(Theme.body(.body, weight: .bold)).foregroundStyle(Theme.fg)
                            Text("\(KpiTile.format(c.members)) clientes · \(KpiTile.format(c.active)) activos · \(KpiTile.format(c.checkinsMonth)) visitas del mes · \(KpiTile.format(c.totalPoints)) puntos")
                                .font(Theme.body(.footnote)).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
    }

    private func cohorts(_ items: [AnalyticsSummary.Cohort]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Retención por mes de registro")
            if items.isEmpty {
                NoDataText()
            } else {
                panel {
                    ForEach(items, id: \.cohortMonth) { c in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(Self.monthName(c.cohortMonth)) · \(KpiTile.format(c.newUsers)) \(c.newUsers == 1 ? "nuevo" : "nuevos")")
                                .font(Theme.body(.body, weight: .bold)).foregroundStyle(Theme.fg)
                            Text("Mes 1: \(Self.retention(c.m1, c)) · Mes 2: \(Self.retention(c.m2, c)) · Mes 3: \(Self.retention(c.m3, c))")
                                .font(Theme.body(.footnote)).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
    }

    private func panel<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        VStack(spacing: 16, content: content)
            .padding(16)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).font(Theme.body(.body)).foregroundStyle(Theme.fg)
            Spacer()
            Text(value).font(Theme.body(.body, weight: .bold)).foregroundStyle(Theme.fg)
        }
        .accessibilityElement(children: .combine)
    }

    /// Igual que la web: "—" si no hubo clientes nuevos o la retención es 0.
    static func retention(_ pct: Double, _ c: AnalyticsSummary.Cohort) -> String {
        guard c.newUsers > 0, pct > 0 else { return "—" }
        return pct.formatted(.number.precision(.fractionLength(0...1)).locale(Locale(identifier: "es_CO"))) + " %"
    }

    /// "2026-10-01" → "octubre de 2026".
    static func monthName(_ iso: String) -> String {
        let parser = DateFormatter()
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.dateFormat = iso.count >= 10 ? "yyyy-MM-dd" : "yyyy-MM"
        parser.timeZone = TimeZone(identifier: "UTC")
        guard let date = parser.date(from: iso) else { return iso }
        let out = DateFormatter()
        out.locale = Locale(identifier: "es_CO")
        out.timeZone = TimeZone(identifier: "UTC")
        out.dateFormat = "MMMM 'de' yyyy"
        return out.string(from: date)
    }
}

private struct NoDataText: View {
    var body: some View {
        Text("Aún no hay datos.")
            .font(Theme.body(.body)).foregroundStyle(Theme.muted)
    }
}

/// Gráfico de barras coral para una serie `label → value`.
struct StatsChartSection: View {
    let title: String
    let subtitle: String
    let series: [AnalyticsSummary.LabeledValue]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                SectionTitle(title)
                Text(subtitle).font(Theme.body(.footnote)).foregroundStyle(Theme.muted)
            }
            if series.allSatisfy({ $0.value == 0 }) {
                NoDataText()
            } else {
                chart
            }
        }
    }

    private var chart: some View {
        Chart(Array(series.enumerated()), id: \.offset) { index, point in
            BarMark(x: .value("Posición", index), y: .value("Valor", point.value))
                .foregroundStyle(Theme.coral)
                .cornerRadius(3)
        }
        .chartXAxis {
            AxisMarks(values: labelIndices) { value in
                AxisValueLabel {
                    if let i = value.as(Int.self), series.indices.contains(i) {
                        Text(series[i].label).font(Theme.body(.caption2)).foregroundStyle(Theme.muted)
                    }
                }
            }
        }
        .chartYAxis {
            AxisMarks(position: .leading) { _ in
                AxisGridLine().foregroundStyle(Theme.surfaceRaised)
                AxisValueLabel().font(Theme.body(.caption2)).foregroundStyle(Theme.muted)
            }
        }
        .frame(height: 180)
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(summary)
    }

    /// Posiciones con etiqueta para el eje X. El servidor etiqueta solo algunas (horas 0, 6, 12, 18);
    /// si hay más de `maxTicks` con etiqueta (días del mes) se adelgazan parejo.
    var labelIndices: [Int] {
        Self.labelIndices(for: series.map(\.label))
    }

    static func labelIndices(for labels: [String], maxTicks: Int = 6) -> [Int] {
        let labeled = labels.indices.filter { !labels[$0].isEmpty }
        guard labeled.count > maxTicks else { return labeled }
        let step = Int((Double(labeled.count) / Double(maxTicks)).rounded(.up))
        return labeled.enumerated().filter { $0.offset % step == 0 }.map(\.element)
    }

    var summary: String {
        let total = series.reduce(0) { $0 + $1.value }
        guard let top = series.max(by: { $0.value < $1.value }) else { return "\(title): sin datos." }
        let label = top.label.isEmpty ? "una franja sin etiqueta" : top.label
        return "\(title). Total \(KpiTile.format(total)). El mayor valor es \(KpiTile.format(top.value)), en \(label)."
    }
}

struct StatsLockedView: View {
    let seePlans: () -> Void

    private let perks = [
        "Altas por día",
        "Actividad por hora y día",
        "Origen de los puntos",
        "Rendimiento por tarjeta",
        "Cohortes de retención",
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Image(systemName: "lock").font(.title).foregroundStyle(Theme.coral)
                .accessibilityHidden(true)
            Text("Estadísticas completas con Elite")
                .font(Theme.display(26)).foregroundStyle(Theme.fg)
                .accessibilityAddTraits(.isHeader)
            Text("Con Elite desbloqueas:")
                .font(Theme.body(.body)).foregroundStyle(Theme.muted)
            VStack(alignment: .leading, spacing: 12) {
                ForEach(perks, id: \.self) { perk in
                    HStack(spacing: 10) {
                        Image(systemName: "checkmark").foregroundStyle(Theme.coral).accessibilityHidden(true)
                        Text(perk).font(Theme.body(.body)).foregroundStyle(Theme.fg)
                    }
                }
            }
            PrimaryButton(title: "Ver planes", action: seePlans)
        }
        .padding(24)
        .frame(maxWidth: .infinity, alignment: .topLeading)
    }
}

#if DEBUG
#Preview("Bloqueado") { StatsLockedView {}.background(Theme.bg).preferredColorScheme(.dark) }
#endif

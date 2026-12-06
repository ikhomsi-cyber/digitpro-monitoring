import SwiftUI
import Charts

struct DashboardView: View {
    @AppStorage("digitpro.colorTheme") private var colorTheme = "emerald"
    @EnvironmentObject private var store: AppStore
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var selectedMonth: String?
    var sample: Overview? = nil
    var sampleAction: ((AppTab) -> Void)? = nil

    private var data: Overview? { sample ?? store.overview }
    private var accent: Color { DP.tint(scheme) }
    private var columns: [GridItem] {
        Array(repeating: GridItem(.flexible(), spacing: 12), count: typeSize.isAccessibilitySize ? 1 : 2)
    }

    var body: some View {
        PageScroll {
            header
            if let data {
                if sample == nil, let error = store.overviewError {
                    InlineError(message: error) { Task { await store.refresh() } }
                }
                cashHero(data)
                monthlyKPIs(data)
                fiscalPosition(data)
                revenueHistory(data)
                shortcuts
                if let expenses = data.expenses, sample == nil {
                    ExpenseCategoriesCard(breakdown: expenses, currentMonth: data.month,
                                          personalExpenses: data.widget?.personalExpensesEur,
                                          digitProExpenses: data.widget?.digitProExpensesEur)
                }
                Label(
                    sample == nil
                        ? "\(data.transactionCount.formatted()) opérations · Actualisé le \(displayTimestamp(data.generatedAt))"
                        : "Aucune donnée réelle ni connexion réseau",
                    systemImage: sample == nil ? "clock" : "lock.shield"
                )
                .font(.caption).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity)
                .multilineTextAlignment(.center)
            } else {
                LoadingOverview()
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .refreshable {
            if sample == nil { await store.refresh() }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 19) {
            HStack(spacing: 10) {
                BrandMark(size: 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text("DigitPro").font(.headline.weight(.bold))
                    Text("MONITORING").font(.caption2.weight(.semibold))
                        .tracking(2.2).foregroundStyle(.secondary)
                }.accessibilityElement(children: .combine)
                Spacer(minLength: 4)
                Button { open(.settings) } label: {
                    Image(systemName: "gearshape").font(.body.weight(.medium))
                        .frame(width: 44, height: 44)
                        .background(DP.surface(scheme), in: Circle())
                        .overlay { Circle().strokeBorder(DP.border(scheme)) }
                }.buttonStyle(.plain)
                 .accessibilityLabel("Réglages")
            }
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .bottom, spacing: 12) { intro; Spacer(minLength: 0); periodBadge }
                VStack(alignment: .leading, spacing: 10) { intro; periodBadge }
            }
        }
        .padding(.top, 5)
    }

    private var intro: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("Vue d’ensemble")
                .font(.system(.largeTitle, design: .default, weight: .semibold))
                .tracking(-0.9).accessibilityAddTraits(.isHeader)
            Text("Trésorerie et activité professionnelle").font(.subheadline)
                .foregroundStyle(.secondary)
        }.fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private var periodBadge: some View {
        if sample != nil {
            Pill(text: "DÉMO", symbol: "testtube.2", color: accent)
                .accessibilityLabel("Préproduction sur données fictives")
        } else if let month = data?.month {
            Pill(text: monthLabel(month, abbreviated: false).capitalized, symbol: "calendar", color: accent)
        }
    }

    private func cashHero(_ data: Overview) -> some View {
        VStack(alignment: .leading, spacing: 19) {
            HStack {
                Label("Trésorerie disponible", systemImage: "wallet.bifold")
                    .font(.subheadline.weight(.medium)).foregroundStyle(.white.opacity(0.82))
                Spacer(minLength: 0)
                Image(systemName: "chart.line.uptrend.xyaxis").font(.title3.weight(.medium))
                    .foregroundStyle(Color(hex: 0x78E5BF))
                    .frame(width: 43, height: 43)
                    .background(.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 13))
                    .accessibilityHidden(true)
            }
            Text(data.dashboard.soldeQontoEur?.euros ?? "Indisponible")
                .font(.system(.largeTitle, design: .default, weight: .semibold))
                .tracking(-1.6).monospacedDigit()
                .contentTransition(.numericText())
                .foregroundStyle(.white)
                .accessibilityLabel(data.dashboard.soldeQontoEur?.euros ?? "Solde indisponible")
            if let comparison = data.balanceComparison {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Label(signed(comparison.deltaEur), systemImage: comparison.deltaEur < 0 ? "arrow.down.right" : "arrow.up.right")
                        .foregroundStyle(comparison.deltaEur < 0 ? Color(hex: 0xFFB4BE) : Color(hex: 0x8EE9C5))
                        .font(.caption.weight(.semibold)).monospacedDigit()
                    Text("vs fin du mois dernier")
                        .foregroundStyle(.white.opacity(0.66)).font(.caption)
                }
                .accessibilityElement(children: .combine)
            }
            Rectangle().fill(.white.opacity(0.15)).frame(height: 1)
            Group {
                if typeSize.isAccessibilitySize {
                    VStack(alignment: .leading, spacing: 16) { heroFact(data); heroDue(data) }
                } else {
                    HStack(alignment: .top, spacing: 16) { heroFact(data); heroDue(data) }
                }
            }
        }
        .padding(typeSize.isAccessibilitySize ? 20 : 23)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 27)
                .fill(LinearGradient(colors: [Color(hex: 0x102D3D), Color(hex: 0x10202F), Color(hex: 0x132331)], startPoint: .topLeading, endPoint: .bottomTrailing))
                .overlay {
                    RoundedRectangle(cornerRadius: 27)
                        .strokeBorder(.white.opacity(0.13), lineWidth: 1)
                }
                .overlay(alignment: .topTrailing) {
                    Circle().trim(from: 0.12, to: 0.72)
                        .stroke(Color(hex: 0x85DABF).opacity(0.15), lineWidth: 1)
                        .frame(width: 200, height: 200).offset(x: 86, y: -94)
                }.clipShape(RoundedRectangle(cornerRadius: 27))
        }
        .accessibilityElement(children: .contain)
    }

    private func heroFact(_ data: Overview) -> some View {
        heroMetric("CA généré", value: data.generatedRevenueHtEur?.euros, caption: "HT depuis janvier")
    }

    private func heroDue(_ data: Overview) -> some View {
        heroMetric("À encaisser", value: data.upcomingInvoice?.amountTtcEur.euros,
                   caption: data.upcomingInvoice.map { "TTC · \($0.statusLabel)" } ?? "Aucun montant renseigné")
    }

    private func heroMetric(_ title: String, value: String?, caption: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption.weight(.medium)).foregroundStyle(.white.opacity(0.73))
            Text(value ?? "—").font(.system(.title3, design: .default, weight: .semibold))
                .foregroundStyle(.white).monospacedDigit()
            Text(caption).font(.caption2).foregroundStyle(.white.opacity(0.69))
        }.frame(maxWidth: .infinity, alignment: .leading)
         .accessibilityElement(children: .combine)
    }

    private func monthlyKPIs(_ data: Overview) -> some View {
        VStack(alignment: .leading, spacing: 11) {
            SectionHeading(title: "Ce mois-ci", subtitle: monthLabel(data.month, abbreviated: false).capitalized)
            LazyVGrid(columns: columns, alignment: .leading, spacing: 12) {
                DPMetricTile(title: "Chiffre d’affaires", value: data.dashboard.caMensuelEur.euros,
                             symbol: "arrow.up.right", color: accent)
                DPMetricTile(title: "Dépenses pro", value: data.dashboard.depensesQontoSasuMoisEur.euros,
                             symbol: "arrow.down.right", color: scheme == .dark ? DP.amber : Color(hex: 0x885714))
            }
        }
    }

    private func fiscalPosition(_ data: Overview) -> some View {
        let cash = data.dashboard.soldeQontoEur
        let debt = data.dashboard.detteTotaleDepuisDebutEur
        let comparisonDebt = data.dashboard.csgComparaison172Eur + data.dashboard.detteTvaDepuisDebutEur
        return VStack(alignment: .leading, spacing: 11) {
            SectionHeading(title: "Couverture fiscale", subtitle: "CSG et TVA")
            DPCard {
                VStack(spacing: 16) {
                    FiscalGauge(rate: "À 9,7 %", cash: cash, debt: debt, symbol: "shield", showsSignedRemaining: false)
                    Divider()
                    FiscalGauge(rate: "À 17,2 %", cash: cash, debt: comparisonDebt, symbol: "checkmark.shield")
                    Divider()
                    DisclosureGroup("Détail des provisions") {
                        VStack(spacing: 0) {
                            MoneyRow(title: "Dette à 9,7 %", amount: debt)
                            MoneyRow(title: "Dette à 17,2 %", amount: comparisonDebt)
                        }.padding(.top, 5)
                    }.font(.subheadline)
                }
            }
        }
    }

    private func revenueHistory(_ data: Overview) -> some View {
        let rows = data.activityMonths
        let selected = rows.first { $0.month == selectedMonth }
        return VStack(alignment: .leading, spacing: 11) {
            SectionHeading(title: "Évolution du CA", subtitle: "Encaissements mensuels · HT")
            DPCard {
                if rows.isEmpty {
                    Label("Aucun historique disponible", systemImage: "chart.xyaxis.line")
                        .font(.subheadline).foregroundStyle(.secondary)
                } else {
                    VStack(alignment: .leading, spacing: 15) {
                        if let selected {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(monthLabel(selected.month, abbreviated: false).capitalized)
                                    .font(.caption).foregroundStyle(.secondary)
                                Text(selected.revenueHtEur.euros).font(.title2.weight(.semibold)).monospacedDigit()
                                if let tjm = selected.tjmHtEur, let days = selected.workedDays {
                                    Text("TJM \(tjm.euros) · \(days) jours")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                            }.accessibilityElement(children: .combine)
                        }
                        Chart(rows) { month in
                            BarMark(x: .value("Mois", month.month), y: .value("Chiffre d’affaires HT", month.revenueHtEur))
                                .cornerRadius(4)
                                .foregroundStyle(month.month == selectedMonth ? accent : accent.opacity(selectedMonth == nil ? 0.58 : 0.22))
                                .accessibilityLabel(monthLabel(month.month, abbreviated: false))
                                .accessibilityValue(month.revenueHtEur.euros)
                        }
                        .chartXSelection(value: $selectedMonth)
                        .chartXAxis {
                            AxisMarks(values: .automatic(desiredCount: 6)) { value in
                                AxisValueLabel {
                                    if let month = value.as(String.self) { Text(monthLabel(month)) }
                                }
                            }
                        }
                        .chartYAxis(.hidden)
                        .frame(height: 145)
                        .accessibilityLabel("Historique mensuel du chiffre d’affaires hors taxes")
                        Menu {
                            Button("Tous les mois") { selectedMonth = nil }
                            ForEach(rows.reversed()) { row in
                                Button(monthLabel(row.month, abbreviated: false).capitalized) { selectedMonth = row.month }
                            }
                        } label: {
                            Label(selected.map { monthLabel($0.month, abbreviated: false).capitalized } ?? "Choisir un mois",
                                  systemImage: "calendar")
                                .font(.subheadline.weight(.medium)).frame(minHeight: 44, alignment: .leading)
                        }.accessibilityHint("Affiche le montant, le TJM et les jours travaillés du mois sélectionné.")
                    }
                }
            }
        }
    }

    private var shortcuts: some View {
        VStack(alignment: .leading, spacing: 11) {
            SectionHeading(title: "Accès rapides")
            LazyVGrid(columns: columns, spacing: 12) {
                shortcut("Activité", symbol: "calendar", tab: .activity)
                shortcut("Opérations", symbol: "arrow.left.arrow.right", tab: .transactions)
                shortcut("Prévisionnel", symbol: "chart.line.uptrend.xyaxis", tab: .forecast)
                if sample == nil {
                    NavigationLink { PiloteView() } label: { shortcutLabel("Pilote", symbol: "paperplane") }
                        .buttonStyle(.plain)
                } else {
                    shortcut("Patrimoine", symbol: "building.2", tab: .finance)
                }
            }
        }
    }

    private func shortcut(_ label: String, symbol: String, tab: AppTab) -> some View {
        Button { open(tab) } label: { shortcutLabel(label, symbol: symbol) }.buttonStyle(.plain)
    }

    private func shortcutLabel(_ label: String, symbol: String) -> some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).foregroundStyle(accent).accessibilityHidden(true)
            Text(label).font(.subheadline.weight(.medium))
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.caption2.bold()).foregroundStyle(.secondary)
                .accessibilityHidden(true)
        }
        .frame(maxWidth: .infinity, minHeight: 46, alignment: .leading)
        .padding(.horizontal, 12)
        .background(DP.surface(scheme), in: RoundedRectangle(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(DP.border(scheme)) }
    }

    private func open(_ tab: AppTab) {
        if let sampleAction { sampleAction(tab) }
        else { store.selectedTab = tab }
    }

    private func signed(_ amount: Double) -> String {
        amount > 0 ? "+" + amount.euros : amount.euros
    }
}

private struct FiscalGauge: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dynamicTypeSize) private var typeSize
    let rate: String
    let cash: Double?
    let debt: Double
    let symbol: String
    var showsSignedRemaining = true

    private var remaining: Double? { cash.map { debt - $0 } }
    private var coverage: Double? { cash.map { debt > 0 ? min(max($0 / debt, 0), 1) : 1 } }
    private var color: Color {
        guard let remaining else { return .secondary }
        if remaining > 0 { return scheme == .dark ? DP.amber : Color(hex: 0x885714) }
        return DP.tint(scheme)
    }
    private var explanation: String {
        guard let remaining else { return "Trésorerie indisponible" }
        if remaining == 0 { return "Provision couverte" }
        if remaining > 0 { return "Reste à couvrir" }
        return showsSignedRemaining ? "Excédent de couverture" : "Rémunération après réserve"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Group {
                if typeSize.isAccessibilitySize {
                    VStack(alignment: .leading, spacing: 5) { title; value }
                } else {
                    HStack(spacing: 12) { title; Spacer(minLength: 4); value }
                }
            }
            if let coverage {
                ProgressView(value: coverage).tint(color)
                    .accessibilityLabel("Provision couverte").accessibilityValue(coverage.formatted(.percent.precision(.fractionLength(0))))
            }
            Text(explanation).font(.caption).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    private var title: some View {
        Label(rate, systemImage: symbol).font(.subheadline.weight(.medium))
    }

    private var value: some View {
        Text(remaining.map { (showsSignedRemaining ? $0 : abs($0)).euros } ?? "—").font(.system(.title3, design: .default, weight: .semibold))
            .monospacedDigit().foregroundStyle(color)
    }
}

func displayTimestamp(_ string: String) -> String {
    let parser = ISO8601DateFormatter()
    parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let date = parser.date(from: string) ?? ISO8601DateFormatter().date(from: string)
    return date?.formatted(date: .abbreviated, time: .shortened) ?? string
}

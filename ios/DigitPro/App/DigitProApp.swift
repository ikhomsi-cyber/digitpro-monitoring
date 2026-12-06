import SwiftUI

@main
struct DigitProApp: App {
    @StateObject private var store = AppStore()
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("digitpro.appearance") private var appearance = "dark"
    @AppStorage("digitpro.colorTheme") private var colorTheme = "emerald"
    var body: some Scene {
        WindowGroup {
            #if DIGITPRO_PREPROD
            MonitoringShowcase()
                .environmentObject(store)
                .environment(\.locale, Locale(identifier: "fr_FR"))
                .preferredColorScheme(appearance == "system" ? nil : appearance == "light" ? .light : .dark)
            #else
            RootView()
                .environmentObject(store)
                .environment(\.locale, Locale(identifier: "fr_FR"))
                .preferredColorScheme(colorTheme == "obsidian" ? .dark : appearance == "system" ? nil : appearance == "light" ? .light : .dark)
                .overlay {
                    if scenePhase != .active && store.signedIn {
                        PageBackground().overlay { BrandMark(size: 70) }.ignoresSafeArea()
                    }
                }
                .task { await store.restore() }
                .onChange(of: scenePhase) { _, phase in if phase == .background { store.protect() } }
                .alert("DigitPro", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
                    Button("OK") { store.error = nil }
                } message: { Text(store.error ?? "") }
            #endif
        }
    }
}
struct RootView: View {
    @AppStorage("digitpro.colorTheme") private var colorTheme = "emerald"
    @EnvironmentObject private var store: AppStore
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        Group {
            if let message = store.configurationError {
                ContentUnavailableView("Configuration requise", systemImage: "gearshape", description: Text(message))
                    .background { PageBackground() }
            } else if store.restoring {
                ZStack {
                    PageBackground()
                    VStack(spacing: 24) { BrandMark(size: 70); Text("DigitPro").font(.largeTitle.bold()); ProgressView() }
                }
            } else if !store.signedIn { LoginView() }
            else if store.locked {
                ZStack {
                    PageBackground()
                    VStack(spacing: 22) {
                        SymbolBadge(symbol: "faceid", color: DP.accent)
                        Text("Votre espace est protégé").font(.title2.bold())
                        Text("Vos finances, en toute confidentialité.").foregroundStyle(.secondary)
                        Button("Déverrouiller") { Task { await store.unlock() } }.buttonStyle(PrimaryButtonStyle())
                        Button("Se déconnecter") { Task { await store.signOut() } }.font(.subheadline)
                    }.frame(maxWidth: 400).padding(28)
                }
            } else { MainTabs() }
        }
        .tint(DP.tint(scheme))
        .toolbarBackground(DP.surface(scheme), for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
    }
}
struct LoginView: View {
    @AppStorage("digitpro.colorTheme") private var colorTheme = "emerald"
    @EnvironmentObject private var store: AppStore
    @Environment(\.colorScheme) private var scheme
    @State private var email = ""
    @State private var password = ""
    @FocusState private var focused: Bool
    var body: some View {
        PageScroll {
            HStack(spacing: 12) {
                BrandMark(); Text("DigitPro").font(.system(.title2, design: .rounded, weight: .bold)); Spacer()
                Pill(text: "VOTRE ESPACE", symbol: "lock.shield", color: DP.tint(scheme))
            }.padding(.top, 28)
            VStack(alignment: .leading, spacing: 16) {
                Eyebrow(text: "Clarté. Sérénité. Liberté.")
                Text("Votre activité.\nUne vision claire.")
                    .font(.system(size: 42, weight: .semibold, design: .rounded)).tracking(-1.6)
                    .fixedSize(horizontal: false, vertical: true)
                Text("Trésorerie, revenus et patrimoine.\nTout DigitPro, à portée de main.")
                    .font(.body).foregroundStyle(.secondary).lineSpacing(4)
            }.padding(.vertical, 22)
            DPCard {
                VStack(alignment: .leading, spacing: 20) {
                    Text("Heureux de vous retrouver").font(.title3.weight(.semibold))
                    VStack(alignment: .leading, spacing: 9) {
                        Eyebrow(text: "Adresse e-mail")
                        HStack {
                            Image(systemName: "envelope").foregroundStyle(.secondary)
                            TextField("vous@exemple.fr", text: $email).keyboardType(.emailAddress)
                                .textContentType(.username).textInputAutocapitalization(.never).autocorrectionDisabled()
                        }.padding(15).background(DP.background(scheme).opacity(0.6), in: RoundedRectangle(cornerRadius: 14))
                    }
                    VStack(alignment: .leading, spacing: 9) {
                        Eyebrow(text: "Mot de passe")
                        HStack {
                            Image(systemName: "lock").foregroundStyle(.secondary)
                            SecureField("Votre mot de passe", text: $password).textContentType(.password).focused($focused)
                                .submitLabel(.go).onSubmit { login() }
                        }.padding(15).background(DP.background(scheme).opacity(0.6), in: RoundedRectangle(cornerRadius: 14))
                    }
                    Button(action: login) {
                        HStack { Spacer(); if store.busy { ProgressView().tint(DP.ink) } else { Text("Accéder à mon espace"); Image(systemName: "arrow.right") }; Spacer() }
                    }.buttonStyle(PrimaryButtonStyle()).disabled(email.isEmpty || password.isEmpty || store.busy)
                        .opacity(email.isEmpty || password.isEmpty ? 0.5 : 1)
                }
            }
            Label("Le même compte, sur tous vos appareils.", systemImage: "iphone.and.arrow.right.inward")
                .font(.caption).foregroundStyle(.secondary).frame(maxWidth: .infinity).padding(.vertical, 10)
        }.scrollDismissesKeyboard(.interactively)
    }
    private func login() {
        guard !email.isEmpty, !password.isEmpty, !store.busy else { return }
        focused = false
        Task { await store.signIn(email: email, password: password); password = "" }
    }
}
struct MainTabs: View {
    @State private var visitedTabs: Set<AppTab> = [.dashboard]
    @AppStorage("digitpro.colorTheme") private var colorTheme = "emerald"
    @EnvironmentObject private var store: AppStore
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        TabView(selection: $store.selectedTab) {
            NavigationStack { DashboardView() }.tag(AppTab.dashboard).tabItem { Label("Accueil", systemImage: "square.grid.2x2") }
            NavigationStack {
                if store.selectedTab == .activity || visitedTabs.contains(.activity) { ActivityView() }
            }.tag(AppTab.activity).tabItem { Label("Activité", systemImage: "calendar.badge.clock") }
            NavigationStack {
                if store.selectedTab == .transactions || visitedTabs.contains(.transactions) { TransactionsView() }
            }.tag(AppTab.transactions).tabItem { Label("Opérations", systemImage: "arrow.left.arrow.right") }
            NavigationStack {
                if store.selectedTab == .forecast || visitedTabs.contains(.forecast) { ForecastView() }
            }.tag(AppTab.forecast).tabItem { Label("Prévisionnel", systemImage: "chart.xyaxis.line") }
            NavigationStack {
                if store.selectedTab == .finance || visitedTabs.contains(.finance) { FinanceView() }
            }.tag(AppTab.finance).tabItem { Label("Patrimoine", systemImage: "building.2") }
            NavigationStack {
                if store.selectedTab == .settings || visitedTabs.contains(.settings) { SettingsView() }
            }.tag(AppTab.settings).tabItem { Label("Réglages", systemImage: "slider.horizontal.3") }
        }.tint(DP.tint(scheme))
            .onChange(of: store.selectedTab) { _, tab in visitedTabs.insert(tab) }
    }
}

#if DIGITPRO_PREPROD
/// A standalone design build: no account, token, network, imports, or production app group.
private struct MonitoringShowcase: View {
    @State private var tab = AppTab.dashboard
    @State private var insight = Insight.forecast
    @State private var showSettings = false
    @State private var filter = OperationFilter.all
    @AppStorage("digitpro.appearance") private var appearance = "dark"
    @Environment(\.colorScheme) private var scheme

    private enum Insight: String, CaseIterable {
        case forecast = "Prévisionnel", finance = "Patrimoine"
    }
    private enum OperationFilter: String, CaseIterable {
        case all = "Toutes", income = "Entrées", expenses = "Sorties"
    }

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack {
                DashboardView(sample: ShowcaseData.overview, sampleAction: open)
            }.tag(AppTab.dashboard).tabItem { Label("Accueil", systemImage: "square.grid.2x2") }
            NavigationStack { activity }.tag(AppTab.activity).tabItem { Label("Activité", systemImage: "calendar") }
            NavigationStack { transactions }.tag(AppTab.transactions)
                .tabItem { Label("Opérations", systemImage: "arrow.left.arrow.right") }
            NavigationStack { insights }.tag(AppTab.forecast)
                .tabItem { Label("Analyses", systemImage: "chart.xyaxis.line") }
        }
        .tint(DP.tint(scheme))
        .sheet(isPresented: $showSettings) {
            NavigationStack {
                PageScroll {
                    SectionHeading(title: "Apparence", subtitle: "Ce réglage concerne uniquement cette préproduction.")
                    Picker("Thème", selection: $appearance) {
                        Text("Système").tag("system")
                        Text("Clair").tag("light")
                        Text("Sombre").tag("dark")
                    }.pickerStyle(.segmented)
                    DPCard {
                        Label("Aucun compte connecté", systemImage: "lock.shield")
                            .font(.subheadline)
                    }
                }
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Fermer") { showSettings = false } } }
                .navigationTitle("Réglages")
                .navigationBarTitleDisplayMode(.inline)
            }.presentationDragIndicator(.visible)
        }
    }

    private func open(_ target: AppTab) {
        switch target {
        case .settings: showSettings = true
        case .finance: insight = .finance; tab = .forecast
        case .forecast: insight = .forecast; tab = .forecast
        default: tab = target
        }
    }

    private func pageHeader(_ title: String, subtitle: String) -> some View {
        VStack(alignment: .leading, spacing: 9) {
            Pill(text: "PRÉPROD · DONNÉES FICTIVES", symbol: "testtube.2", color: DP.tint(scheme))
            Text(title).font(.largeTitle.weight(.semibold)).accessibilityAddTraits(.isHeader)
            Text(subtitle).font(.subheadline).foregroundStyle(.secondary)
        }.padding(.top, 8)
    }

    private var activity: some View {
        PageScroll {
            pageHeader("Activité", subtitle: "Votre rythme de travail et vos jours facturés.")
            DPMetricTile(title: "Jours travaillés", value: "16 / 20", caption: "Avril 2026",
                         symbol: "calendar.badge.checkmark", color: DP.tint(scheme))
            DPCard {
                VStack(alignment: .leading, spacing: 14) {
                    SectionHeading(title: "Objectif du mois", subtitle: "16 jours facturés sur 20")
                    ProgressView(value: 0.8).accessibilityLabel("Objectif du mois").accessibilityValue("80 pour cent")
                    Divider()
                    MoneyRow(title: "CA sécurisé HT", amount: 12_800, symbol: "checkmark.shield", color: DP.tint(scheme))
                    MoneyRow(title: "TJM HT", amount: 800, symbol: "eurosign")
                }
            }
        }.toolbar(.hidden, for: .navigationBar)
    }

    private var transactions: some View {
        PageScroll {
            pageHeader("Opérations", subtitle: "Le journal de vos entrées et sorties.")
            Picker("Filtre des opérations", selection: $filter) {
                ForEach(OperationFilter.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }.pickerStyle(.segmented)
            DPCard {
                VStack(spacing: 0) {
                    ForEach(ShowcaseData.operations.filter {
                        filter == .all || (filter == .income && $0.amount > 0) || (filter == .expenses && $0.amount < 0)
                    }) { item in
                        MoneyRow(title: item.label, amount: item.amount, symbol: item.symbol,
                                 color: item.amount > 0 ? DP.tint(scheme) : .secondary)
                        Divider().accessibilityHidden(true)
                    }
                }
            }
        }.toolbar(.hidden, for: .navigationBar)
    }

    private var insights: some View {
        PageScroll {
            pageHeader("Analyses", subtitle: "Une lecture du prévisionnel et du patrimoine.")
            Picker("Type d’analyse", selection: $insight) {
                ForEach(Insight.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }.pickerStyle(.segmented)
            if insight == .forecast {
                let forecast = ShowcaseData.overview.forecast
                DPMetricTile(title: "CA projeté", value: forecast.projectedRevenueHtEur.euros,
                             caption: "HT · scénario fictif", symbol: "chart.line.uptrend.xyaxis", color: DP.tint(scheme))
                DPCard {
                    MoneyRow(title: "Trésorerie projetée", amount: forecast.projectedCashEur, symbol: "wallet.bifold")
                    MoneyRow(title: "CSG projetée", amount: forecast.projectedCsgEur, symbol: "shield")
                }
            } else {
                let lmnp = ShowcaseData.overview.lmnp
                DPMetricTile(title: "Revenu locatif net", value: lmnp.revenuNet.euros,
                             caption: "Exemple LMNP · net avant fiscalité", symbol: "building.2", color: DP.tint(scheme))
                DPCard {
                    MoneyRow(title: "Loyers", amount: lmnp.totalLoyers, symbol: "arrow.up.right")
                    MoneyRow(title: "Charges", amount: lmnp.totalDepenses, symbol: "arrow.down.right", color: .secondary)
                }
            }
        }.toolbar(.hidden, for: .navigationBar)
    }
}

private enum ShowcaseData {
    struct Operation: Identifiable {
        let id: String
        let label: String
        let amount: Double
        let symbol: String
    }

    static let operations: [Operation] = [
        .init(id: "sample-1", label: "Facture exemple · Studio Alpha", amount: 7000, symbol: "arrow.down.left"),
        .init(id: "sample-2", label: "Logiciel de gestion", amount: -48.40, symbol: "desktopcomputer"),
        .init(id: "sample-3", label: "Déplacement client", amount: -63.85, symbol: "tram"),
        .init(id: "sample-4", label: "Acompte exemple · Atelier Bêta", amount: 2600, symbol: "arrow.down.left")
    ]

    static let overview: Overview = {
        let months = [
            RevenueMonth(month: "2025-11", revenueHtEur: 8800, expensesEur: 680, workedDays: 11, tjmHtEur: 800),
            RevenueMonth(month: "2025-12", revenueHtEur: 11_200, expensesEur: 712, workedDays: 14, tjmHtEur: 800),
            RevenueMonth(month: "2026-01", revenueHtEur: 8000, expensesEur: 620, workedDays: 10, tjmHtEur: 800),
            RevenueMonth(month: "2026-02", revenueHtEur: 11_200, expensesEur: 540, workedDays: 14, tjmHtEur: 800),
            RevenueMonth(month: "2026-03", revenueHtEur: 13_600, expensesEur: 811, workedDays: 17, tjmHtEur: 800),
            RevenueMonth(month: "2026-04", revenueHtEur: 12_800, expensesEur: 1027, workedDays: 16, tjmHtEur: 800)
        ]
        return Overview(
            upcomingInvoice: .init(amountHtEur: 6200, amountTtcEur: 7440, dueInDays: 12, statusLabel: "Dans 12 jours"),
            generatedRevenueHtEur: 45_600, cashForecast: nil,
            version: 1, generatedAt: "2026-04-28T10:00:00Z", month: "2026-04", transactionCount: 48,
            balanceComparison: .init(deltaEur: 3520, percent: 9.2), expenses: nil, widget: nil,
            activityMonths: months,
            dashboard: .init(caMensuelEur: 12_800, soldeQontoEur: 41_780.20, depensesQontoSasuMoisEur: 1027.50,
                             caAnnuelEncaisseHtEur: 45_600, netDansMaPocheMoisEur: 4900, detteCsgDepuisDebutEur: 18_000,
                             csgComparaison172Eur: 26_800, detteTvaDepuisDebutEur: 10_400,
                             detteTotaleDepuisDebutEur: 28_400, resteAVerserApresCashEur: 0, ytdMonthly: months),
            forecast: .init(year: 2026, projectedRevenueHtEur: 134_400, projectedPersonalIncomeEur: 66_800,
                            projectedCsgEur: 19_500, projectedCashEur: 52_800, monthlySeries: [],
                            confidence: .init(label: "Exemple", score: 0), detail: .init(basisLabel: "Données fictives")),
            treasury: .init(verseCeMois: 0, ikMois: 0, ndfMois: 0, bncMois: 0),
            lmnp: .init(purchasePriceEur: 151_000, totalLoyers: 9600, totalDepenses: 2800, revenuNet: 6800,
                        rentabiliteBrutePct: nil, rentabiliteNettePct: nil, months: []),
            ndf: .init(totalEur: 0, transactions: [])
        )
    }()
}
#endif

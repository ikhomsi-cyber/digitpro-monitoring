import { DailyFinancialAssistant } from "@/components/dashboard/DailyFinancialAssistant";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { ArrowUpRight } from "lucide-react";
import {
  getSupabaseRuntimeMode,
  reportSupabaseEnvDiagnostics
} from "@/lib/supabase/config";
import {
  getDashboardEffectiveDataMode,
  isDashboardDemoPreferenceActive
} from "@/lib/dashboard-demo-preference";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  loadAllUserTransactionsFromSupabase
} from "@/lib/supabase/fetch-all-transactions";
import { getMonitoringDemoTransactions, MONITORING_DEMO_CASH_EUR } from "@/lib/mock-data";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import { mapExpenseCategoryLabel } from "@/lib/expense-category-map";
import nextDynamic from "next/dynamic";
import { analyzeLmnp } from "@/lib/lmnp-analyze";
import { readHiwayIkForecast, type HistoricalAmount } from "@/lib/sasu-is-history";
import { DashboardClient } from "./DashboardClient";
import { DashboardSectionProvider } from "@/components/dashboard/DashboardSectionContext";
import {ChatEntry} from "@/components/dashboard/ChatEntry";
import {InvestEntry} from "@/components/dashboard/InvestEntry";
import { CoursesEntry } from "@/components/dashboard/CoursesEntry";

const LMNPClient = nextDynamic(
  () => import("@/app/lmnp/LMNPClient").then((mod) => ({ default: mod.LMNPClient })),
  { loading: () => null }
);
import { Logo } from "@/components/ui/Logo";
import { DashboardFloatingDock } from "@/components/dashboard/DashboardFloatingDock";
import { dashboardEntry } from "@/lib/dashboard-route";
import { DashboardSettingsSheet } from "@/components/dashboard/DashboardSettingsSheet";
import { BillableActivityProvider } from "@/components/dashboard/BillableActivityContext";
import { BILLABLE_CLIENT_TJM_HT, type BillableRatePeriod } from "@/lib/billable-client-days";
import { computeDashboardHeroStats } from "@/lib/dashboard-hero-stats";
import { loadStoredHiwayInvoices } from "@/lib/gmail/hiway-invoice-store";
import type { HiwayInvoice } from "@/lib/gmail/hiway-invoice-parser";
import { loadQontoLiveBalanceEur } from "@/lib/qonto/live-balance";
import {
  loadBillableActivitySettings
} from "@/lib/supabase/dashboard-loaders";
import { isDarkModeUiEnabled } from "@/lib/dark-mode-flag";
import { isPowensCloudConfigured } from "@/lib/powens/cloud-api";
import {
  powensPersonalSyncUiEnabled,
  powensPrimaryImportAxis
} from "@/lib/powens/config";
import { DashboardShellReady } from "@/components/dashboard/DashboardShellReady";
import { MonitoringPageHeader } from "@/components/dashboard/MonitoringPageHeader";
import { DashboardDummyDataProvider } from "@/components/dashboard/DashboardDisplayFormatContext";
import { isDashboardDummyDataActive } from "@/lib/dashboard-dummy-data-preference";

function parseDashboardScopeParam(
  sp: Record<string, string | string[] | undefined> | undefined
): "pro" | "personal" | null {
  if (!sp) return null;
  const raw = sp.scope;
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "personal") return "personal";
  if (v === "pro") return "pro";
  return null;
}

/** Empreinte légère des données visibles : une recatégorisation doit rafraîchir le client. */
function dashboardTransactionsSyncKey(transactions: readonly DashboardTx[]): string {
  let hash = 2_166_136_261;
  for (const tx of transactions) {
    const value = `${tx.id}:${tx.category}:${tx.categoryManual ? "1" : "0"}:${tx.scope ?? "pro"}`;
    for (let index = 0; index < value.length; index++) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16_777_619);
    }
  }
  return `${transactions.length}:${(hash >>> 0).toString(36)}`;
}


/** Always evaluate Supabase env + session at request time. */
export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialDashboardScope = parseDashboardScopeParam(sp);
  const entryParams = new URLSearchParams();
  for (const key of ["panel", "section"] as const) {
    const value = sp[key];
    if (typeof value === "string") entryParams.set(key, value);
    else if (value?.[0]) entryParams.set(key, value[0]);
  }
  const entry = dashboardEntry(entryParams);
  const showLmnpPanel = entry === "lmnp";
  const coursesOnly = entry === "courses";
  const investOnly = entry === "invest";
  const chatOnly = entry === "chat";
  reportSupabaseEnvDiagnostics("app/dashboard/page");

  const envMode = getSupabaseRuntimeMode();
  const cookieStore = await cookies();
  const dataMode = getDashboardEffectiveDataMode(envMode, cookieStore);
  const demoPreferenceOn =
    envMode === "SUPABASE" && isDashboardDemoPreferenceActive(cookieStore);

  const supabase = envMode === "SUPABASE" ? await createSupabaseServerClient() : null;

  const user = !supabase
    ? null
    : (
        await supabase.auth.getUser()
      ).data.user;

  // If Supabase exists but user isn't logged in, show login prompt.
  if (envMode === "SUPABASE" && !user) {
    return (
      <div className="premium-dashboard-page flex min-h-dvh items-center justify-center px-6 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <Logo className="mx-auto mb-8" />
          <div className="h-eyebrow">Session expirée</div>
          <h1 className="mt-2 h-display">Veuillez vous reconnecter.</h1>
          <div className="mt-8">
            <Link href="/login" className="premium-cta inline-flex">
              Aller à la connexion <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const demoMode = dataMode === "DEMO" || demoPreferenceOn;
  const showDarkModeToggle = isDarkModeUiEnabled();
  const powensCloudEnabled = isPowensCloudConfigured();
  const powensPersonalSyncEnabled = powensCloudEnabled && powensPersonalSyncUiEnabled();
  const powensPrimaryAxis = powensPrimaryImportAxis();
  const dummyDataActive = isDashboardDummyDataActive(cookieStore);

  return (
    <DashboardDummyDataProvider active={dummyDataActive}>
    <Suspense fallback={null}>
      <DashboardSectionProvider key={`${user?.id??"demo"}:${demoMode}`} demoMode={demoMode} entry={entry}>
    <div data-page="dashboard" className="premium-dashboard-page dp-workspace">
      <MonitoringPageHeader demoMode={demoMode} lmnp={showLmnpPanel} controls={<>
        {user ? <DailyFinancialAssistant key={user.id} userId={user.id} demoMode={demoMode} /> : null}
        <DashboardSettingsSheet
          envMode={envMode}
          dataMode={dataMode}
          demoPreferenceOn={demoPreferenceOn}
          showDummyDataToggle={envMode === "SUPABASE"}
          showDarkModeToggle={showDarkModeToggle}
          showLogout={envMode !== "DEMO"}
          userEmail={user?.email}
          canWrite={dataMode === "SUPABASE"}
          powensCloudEnabled={powensCloudEnabled}
          powensPersonalSyncEnabled={powensPersonalSyncEnabled}
          powensPrimaryImportAxis={powensPrimaryAxis}
        />
      </>} />
      <DashboardShellReady />
      {chatOnly ? <ChatEntry demoMode={demoMode} /> :
        investOnly ? <InvestEntry demoMode={demoMode} /> :
        coursesOnly ? <CoursesEntry demoMode={demoMode} ownerId={user?.id} /> : (
          <Suspense fallback={<DashboardOpeningPlaceholder />}>
            <DashboardFinancialContent
              dataMode={dataMode} demoPreferenceOn={demoPreferenceOn} supabase={supabase}
              userId={user?.id} hiwayIk={readHiwayIkForecast(process.env.DIGITPRO_IS_HIWAY_IK_HISTORY, user?.email, !demoMode && !dummyDataActive)} initialDashboardScope={initialDashboardScope} showLmnpPanel={showLmnpPanel}
            />
          </Suspense>
        )}

      <DashboardFloatingDock />

      <footer className="mt-10 flex flex-col gap-2 border-t border-ink-200/80 pt-5 text-xs text-ink-500 dark:border-white/[0.08] dark:text-white/40 sm:flex-row sm:items-center sm:justify-between">
        {(envMode === "DEMO" || demoPreferenceOn || dummyDataActive) ? (
        <div className="flex items-center gap-2">
          <Logo size={20} withWordmark={false} />
          <span>
            {envMode === "DEMO"
              ? "Mode démo (mock) · ne remplace pas un conseil comptable."
              : demoPreferenceOn
                ? "Mode démo volontaire · données fictives."
                : "Affichage masqué : montants fictifs."}
          </span>
        </div>
        ) : <span aria-hidden />}
        <span className="font-medium text-ink-500 dark:text-white/45">
          © {new Date().getFullYear()} DigitPro. Conçu par Iliass KHOMSI.
        </span>
      </footer>
    </div>
      </DashboardSectionProvider>
    </Suspense>
    </DashboardDummyDataProvider>
  );
}


function DashboardOpeningPlaceholder() {
  return (
    <div role="status" className="dp-financial-grid">
      <span className="sr-only">Chargement des données financières</span>
      {[0, 1].map((card) => (
        <div key={card} aria-hidden="true" className="dp-panel min-h-44 sm:min-h-56 motion-safe:animate-pulse">
          <div className="h-4 w-28 rounded bg-[var(--dp-accent-soft)]" />
          <div className="mt-4 h-10 w-40 max-w-full rounded-xl bg-[var(--dp-accent-soft)]" />
          <div className="mt-5 h-3 w-24 rounded bg-[var(--dp-accent-soft)]" />
        </div>
      ))}
    </div>
  );
}

async function DashboardFinancialContent({
  dataMode, demoPreferenceOn, supabase, userId, hiwayIk, initialDashboardScope, showLmnpPanel
}: {
  dataMode: "DEMO" | "SUPABASE";
  demoPreferenceOn: boolean;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  userId?: string;
  hiwayIk?: HistoricalAmount;
  initialDashboardScope: "pro" | "personal" | null;
  showLmnpPanel: boolean;
}) {
  const demoTransactions: DashboardTx[] = dataMode === "DEMO" ? getMonitoringDemoTransactions().map((t) => ({
    id: t.id,
    date: t.date,
    label: t.label,
    category: mapExpenseCategoryLabel(t.category),
    amount: t.amount,
    company: (t.company ?? "").trim(),
    scope: t.scope === "personal" ? "personal" : "pro"
  })) : [];

  let rawRowsMapped: DashboardTx[] = [];
  let transactionsLoadError: string | null = null;
  let transactionYearBounds: {
    minYear: number;
    maxYear: number;
    minDateIso: string;
    maxDateIso: string;
  } | null = null;
  let initialBillableWorkDays: string[] = [];
  let initialBillableVacationDays: string[] = [];
  let initialBillableTjmHt: number | null = null;
  let initialAnnualRevenueTargetHt: number | null = null;
  let initialBillableCommuteDays: string[] = [];
  let initialMileageExtraKmByMonth: Record<string, number> = {};
  let billableRatePeriods: BillableRatePeriod[] = [];
  let qontoLiveBalanceEur: number | null = null;
  let syncFullHistoryOnMount = false;
  let initialHiwayInvoices: HiwayInvoice[] | undefined;

  if (dataMode === "SUPABASE" && supabase) {
    const transactionsPromise = (async () => {
      console.time("dashboard:transactions");
      try {
        return await loadAllUserTransactionsFromSupabase(supabase);
      } finally {
        console.timeEnd("dashboard:transactions");
      }
    })();

    const [transactionsRes, billableRes, liveBalance, storedInvoices] = await Promise.all([
      transactionsPromise,
      userId
        ? loadBillableActivitySettings(supabase, userId)
        : Promise.resolve({
            initialBillableWorkDays: [],
            initialBillableVacationDays: [],
            initialBillableCommuteDays: [],
            initialMileageExtraKmByMonth: {},
            initialBillableTjmHt: null,
            initialAnnualRevenueTargetHt: null,
            billableRatePeriods: []
          }),
      loadQontoLiveBalanceEur(userId),
      userId
        ? loadStoredHiwayInvoices(supabase, userId).catch(() => undefined)
        : Promise.resolve(undefined)
    ]);
    qontoLiveBalanceEur = liveBalance;
    rawRowsMapped = transactionsRes.transactions;
    transactionsLoadError = transactionsRes.errorMessage ?? null;
    initialHiwayInvoices = storedInvoices;
    const newest = rawRowsMapped[0]?.date;
    const oldest = rawRowsMapped.at(-1)?.date;
    if (newest && oldest) {
      transactionYearBounds = {
        minYear: Number(oldest.slice(0, 4)), maxYear: Number(newest.slice(0, 4)),
        minDateIso: oldest, maxDateIso: newest
      };
    }
    initialBillableWorkDays = billableRes.initialBillableWorkDays;
    initialBillableVacationDays = billableRes.initialBillableVacationDays;
    initialBillableCommuteDays = billableRes.initialBillableCommuteDays;
    initialMileageExtraKmByMonth = billableRes.initialMileageExtraKmByMonth;
    initialBillableTjmHt = billableRes.initialBillableTjmHt;
    initialAnnualRevenueTargetHt = billableRes.initialAnnualRevenueTargetHt;
    billableRatePeriods = billableRes.billableRatePeriods;
    // En cas d'échec partiel, ne jamais présenter les dettes comme complètes.
    syncFullHistoryOnMount = Boolean(transactionsRes.errorMessage);
    if (transactionsRes.errorMessage) {
      console.warn("[dashboard] transactions:", transactionsRes.errorMessage);
    }
  }

  const transactions: DashboardTx[] = dataMode === "DEMO" ? demoTransactions : rawRowsMapped;

  const syncKey = dashboardTransactionsSyncKey(transactions);
  const demoMode = dataMode === "DEMO" || demoPreferenceOn;
  const heroStats = computeDashboardHeroStats(transactions, new Date(), {
    qontoLiveBalanceEur: dataMode === "SUPABASE" ? qontoLiveBalanceEur : MONITORING_DEMO_CASH_EUR
  });
  const heroContextMessage =
    !supabase
      ? "Les montants et mouvements présentés sont fictifs."
      : demoPreferenceOn
        ? "Prévisualisation hors base. Utilisez le commutateur pour revenir aux données Supabase."
        : "";
  const showContextBanner = !supabase || demoPreferenceOn;
  const billableTjmHt = initialBillableTjmHt ?? BILLABLE_CLIENT_TJM_HT;
  const persistBillableToSupabase = dataMode === "SUPABASE";
  return (
    <BillableActivityProvider
      tjmHt={billableTjmHt}
      billableRatePeriods={billableRatePeriods}
      persistToSupabase={persistBillableToSupabase}
      initialWorkDayIsos={initialBillableWorkDays}
      initialVacationDayIsos={initialBillableVacationDays}
      initialCommuteDayIsos={initialBillableCommuteDays}
      initialMileageExtraKmByMonth={initialMileageExtraKmByMonth}
      initialAnnualRevenueTargetHt={initialAnnualRevenueTargetHt}
    >
      {showLmnpPanel ? (
        <LMNPClient
          analysis={analyzeLmnp(transactions)}
          demoMode={demoMode}
          loadError={transactionsLoadError}
        />
      ) : (
            <DashboardClient
              syncKey={syncKey}
              ownerId={userId}
              hiwayIk={hiwayIk}
              initialTransactions={transactions}
              initialHiwayInvoices={initialHiwayInvoices}
              transactionYearBounds={transactionYearBounds}
              initialDashboardScope={initialDashboardScope}
              heroStats={heroStats}
              heroContextMessage={heroContextMessage}
              showContextBanner={showContextBanner}
              demoMode={demoMode}
              loadError={transactionsLoadError}
              syncFullHistoryOnMount={syncFullHistoryOnMount}
            />
      )}
    </BillableActivityProvider>
  );
}

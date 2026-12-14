"use client";

import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { clsx } from "clsx";
import { computeKpiTrend, type KpiTrend } from "@/lib/kpi-month-trend";
import { analyzeValeurReelle } from "@/lib/valeur-reelle-analyze";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import { useDashboardDisplayFormat } from "@/components/dashboard/DashboardDisplayFormatContext";
import { KpiTrendBadge } from "@/components/dashboard/KpiTrendBadge";
import { dashboardInsightCard } from "@/lib/dashboard-surfaces";

export type RevenueAllocationInput = {
  caHtEur: number;
  bncEur: number;
  fraisPersoEur: number;
  impotsEur?: number;
  csgEur: number;
  fraisDigitProEur: number;
};

type AllocationSegment = {
  id: string;
  label: string;
  flowLabel: string;
  valueEur: number;
  colorClass: string;
  textClass: string;
  tooltip: string;
};

type Props = {
  allocation: RevenueAllocationInput;
  formatEuro: (n: number) => string;
  formatInt: (n: number) => number;
  trend?: KpiTrend | null;
};

function buildSegments(allocation: RevenueAllocationInput): AllocationSegment[] {
  // NOTE: Impôts are displayed for information only and must not be included
  // in the allocation slices or percentage calculations. Keep the BNC value
  // as the real BNC (before deducting impôts) so the UI shows the true BNC.
  return [
    {
      id: "bnc",
      label: "BNC net",
      flowLabel: "BNC net",
      // Do not subtract impôts here: show the real BNC amount
      valueEur: Math.max(0, allocation.bncEur),
      colorClass: "bg-emerald-500 dark:bg-emerald-400",
      textClass: "text-ink-700 dark:text-white/75",
      tooltip:
        "BNC réel (avant prise en compte informative des impôts)."
    },
    {
      id: "personal",
      label: "Perso",
      flowLabel: "Personal",
      valueEur: Math.max(0, allocation.fraisPersoEur),
      colorClass: "bg-sky-500 dark:bg-sky-400",
      textClass: "text-ink-700 dark:text-white/75",
      tooltip:
        "Charges personnelles couvertes sur l'activité : repas, indemnités kilométriques et frais perso refacturés."
    },
    {
      id: "csg",
      label: "CSG",
      flowLabel: "CSG",
      valueEur: Math.max(0, allocation.csgEur),
      colorClass: "bg-amber-500 dark:bg-amber-400",
      textClass: "text-ink-600 dark:text-white/65",
      tooltip:
        "Cotisations sociales (CSG) provisionnées sur le chiffre d'affaires du mois en cours."
    },
    {
      id: "expenses",
      label: "Dépenses",
      flowLabel: "Expenses",
      valueEur: Math.max(0, allocation.fraisDigitProEur),
      colorClass: "bg-violet-500 dark:bg-violet-400",
      textClass: "text-ink-600 dark:text-white/65",
      tooltip:
        "Frais obligatoires DigitPro (compta, assurances, outils) imputés au TJM et déduits du revenu disponible."
    }
  ];
}

function AllocationTooltip({
  segment,
  pct,
  formatEuro
}: {
  segment: AllocationSegment;
  pct: number;
  formatEuro: (n: number) => string;
}) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-max max-w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-ink-200 bg-white px-3 py-2 text-left text-[10px] font-medium leading-snug text-ink-700 shadow-[0_18px_60px_-24px_rgba(0,0,0,0.35)] group-focus-within/segment:block group-hover/segment:block dark:border-cyan-100/[0.12] dark:bg-[#0b3038] dark:text-white/80"
    >
      <span className="block font-bold text-ink-900 dark:text-white">{segment.label}</span>
      <span className="mt-1 block tabular-nums">
        {formatEuro(segment.valueEur)} · {pct.toFixed(1)} % du mois
      </span>
      <span className="mt-1.5 block text-ink-500 dark:text-white/50">{segment.tooltip}</span>
    </span>
  );
}

export function RevenueAllocationChart({ allocation, formatEuro, formatInt, trend }: Props) {
  const revenueEur = Math.max(0, allocation.caHtEur);
  const impotsEur = Math.max(0, allocation.impotsEur ?? 0);
  const segments = useMemo(() => buildSegments(allocation), [allocation]);
  const allocatedTotal = segments.reduce((sum, s) => sum + s.valueEur, 0);
  const barDenominator = Math.max(revenueEur, allocatedTotal, 1);

  // Keep Impôts visible in the breadcrumb/flow steps for context but do not
  // include it in the chart slices or percentage calculations.
  const flowSteps = [
    { label: "Revenue", valueEur: revenueEur, emphasized: true },
    ...segments.map((s) => ({ label: s.flowLabel, valueEur: s.valueEur, emphasized: false })),
    ...(impotsEur > 0 ? [{ label: "Impôts", valueEur: impotsEur, emphasized: false }] : [])
  ];

  return (
    <div className={dashboardInsightCard}>
      <p className="text-sm text-ink-500 dark:text-white/50">Allocation du revenu</p>
      <div className="mt-1 flex flex-wrap items-baseline gap-2">
        <p className="font-display text-2xl font-semibold tabular-nums text-ink-900 dark:text-white">
          {formatEuro(revenueEur)}
          <span className="ml-1.5 text-sm font-medium text-ink-500 dark:text-white/45">HT · mois</span>
        </p>
        <KpiTrendBadge trend={trend} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1 text-xs text-ink-500 dark:text-white/45">
        {flowSteps.map((step, index) => (
          <span key={step.label} className="inline-flex items-center gap-1">
            {index > 0 ? <ArrowRight className="h-3 w-3 shrink-0 opacity-40" aria-hidden /> : null}
            <span
              className={clsx(
                "rounded-full px-2 py-0.5 font-medium",
                step.emphasized
                  ? "bg-ink-100/80 text-ink-700 dark:bg-white/[0.08] dark:text-white/75"
                  : "text-ink-600 dark:text-white/55"
              )}
            >
              {step.label}
            </span>
          </span>
        ))}
      </div>

      <div
        className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-ink-200/60 dark:bg-white/[0.08]"
        role="img"
        aria-label="Répartition du revenu mensuel entre BNC net, impôts, charges perso, CSG et dépenses"
      >
        {segments.map((segment) => {
          const pct = (segment.valueEur / barDenominator) * 100;
          if (pct <= 0) return null;
          return (
            <div
              key={segment.id}
              className={clsx("group/segment relative h-full min-w-[4px] focus-within:z-10 hover:z-10", segment.colorClass)}
              style={{ width: `${pct}%` }}
              tabIndex={0}
              aria-label={`${segment.label} : ${formatEuro(segment.valueEur)} sur le mois, ${pct.toFixed(1)} pour cent`}
            >
              <AllocationTooltip segment={segment} pct={pct} formatEuro={formatEuro} />
            </div>
          );
        })}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {segments.map((segment) => {
          const pct = (segment.valueEur / barDenominator) * 100;
          return (
            <li
              key={`legend-${segment.id}`}
              className="group/segment relative inline-flex max-w-full items-center gap-1.5 text-ink-600 dark:text-white/60"
              tabIndex={0}
            >
              <AllocationTooltip segment={segment} pct={pct} formatEuro={formatEuro} />
              <span className={clsx("h-2 w-2 shrink-0 rounded-full", segment.colorClass)} aria-hidden />
              <span className="truncate">{segment.label}</span>
              <span className="font-medium tabular-nums text-ink-800 dark:text-white/85">
                {formatEuro(segment.valueEur)}
              </span>
              <span className="tabular-nums text-ink-500 dark:text-white/45">{formatInt(pct)} %</span>
            </li>
          );
        })}
      </ul>

      {/* Impôts shown as informational only (not included in chart slices or % totals) */}
      {impotsEur > 0 ? (
        <div className="mt-2 flex items-center gap-3 text-xs text-ink-600 dark:text-white/60">
          <span className="rounded-full bg-yellow-400/20 px-2 py-0.5 text-sm font-medium text-yellow-700 dark:text-yellow-200">
            Impôts
          </span>
          <span className="font-medium tabular-nums">{formatEuro(impotsEur)}</span>
          <span className="text-ink-500 dark:text-white/45">affiché à titre informatif — non inclus dans la répartition</span>
        </div>
      ) : null}
    </div>
  );
}


// Keep the two transaction passes out of other dashboard sections.
export function OverviewRevenueAllocation({ monthKey, transactions }: {
  monthKey: string;
  transactions: DashboardTx[];
}) {
  const fmt = useDashboardDisplayFormat();
  const selectedMonthAllocation = useMemo(() => {
    const now = new Date(`${monthKey}-01`);
    const analysis = analyzeValeurReelle(transactions, { years: null, month: monthKey, now });
    return {
      caHtEur: Math.max(0, analysis.cashTree.caFactureEur),
      bncEur: Math.max(0, analysis.cashTree.bncEur),
      fraisPersoEur: Math.max(0, analysis.cashTree.personalChargesEur),
      impotsEur: Math.max(0, analysis.cashTree.impotUtiliseEur),
      csgEur: Math.max(0, analysis.cashTree.csgEur),
      fraisDigitProEur: Math.max(0, analysis.cashTree.mandatoryFeesEur)
    };
  }, [monthKey, transactions]);

  const selectedMonthRevenueAllocationTrend = useMemo(() => {
    const [year, month] = monthKey.split("-");
    const prev = new Date(Number(year), Number(month) - 2, 1);
    const previousMonthKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
    const previousAnalysis = analyzeValeurReelle(transactions, {
      years: null,
      month: previousMonthKey,
      now: prev
    });
    return computeKpiTrend(
      selectedMonthAllocation.caHtEur,
      Math.max(0, previousAnalysis.cashTree.caFactureEur)
    );
  }, [monthKey, transactions, selectedMonthAllocation.caHtEur]);

  return <RevenueAllocationChart allocation={selectedMonthAllocation} trend={selectedMonthRevenueAllocationTrend} formatEuro={fmt.euro} formatInt={fmt.int} />;
}

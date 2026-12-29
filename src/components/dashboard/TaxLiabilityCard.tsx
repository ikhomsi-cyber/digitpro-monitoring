"use client";

import { useMemo } from "react";
import { clsx } from "clsx";
import { Landmark } from "lucide-react";
import {
  computeTaxLiabilityCoverage,
  formatTruncatedPctFr,
  type TaxLiabilityCoverageTone
} from "@/lib/tax-liability";
import { dashboardInsightCard } from "@/lib/dashboard-surfaces";

type Props = {
  isYear?: boolean;
  cashEur: number | null;
  vatEur: number;
  csg172Eur: number;
  statsReady: boolean;
  formatEuro: (n: number) => string;
};

const COVERAGE_STYLES: Record<TaxLiabilityCoverageTone, { bar: string; label: string }> = {
  green: {
    bar: "bg-emerald-500 dark:bg-emerald-400",
    label: "Couverture confortable"
  },
  orange: {
    bar: "bg-amber-500 dark:bg-amber-400",
    label: "Couverture limite"
  },
  red: {
    bar: "bg-rose-500 dark:bg-rose-400",
    label: "Trésorerie insuffisante"
  },
  neutral: {
    bar: "bg-ink-400 dark:bg-white/40",
    label: "Aucune dette provisionnée"
  }
};

export function TaxLiabilityCard({
  isYear = false,
  cashEur,
  vatEur,
  csg172Eur,
  statsReady,
  formatEuro
}: Props) {
  const coverage = useMemo(
    () => computeTaxLiabilityCoverage({ cashEur, vatEur, csg172Eur }),
    [cashEur, vatEur, csg172Eur]
  );

  const styles = COVERAGE_STYLES[coverage.coverageTone];
  const barWidthPct =
    coverage.coveragePct == null ? 0 : Math.max(0, Math.min(100, coverage.coveragePct));

  const breakdownTotal = coverage.totalLiabilityEur || 1;

  return (
    <section className={clsx(dashboardInsightCard, "dp-tax")} aria-labelledby="dp-tax-heading">
      <div className="dp-tax-heading">
        <span className="dp-tax-icon"><Landmark size={18} aria-hidden="true" /></span>
        <h2 id="dp-tax-heading" className="dp-panel-title">{isYear ? "Scénario TVA et CSG · hors IS" : "Dettes fiscales"}</h2>
      </div>
      <div className="dp-tax-total">
        <p className="tabular-nums" aria-busy={!statsReady}>
          {statsReady ? formatEuro(coverage.totalLiabilityEur) : "Calcul…"}
        </p>
      </div>

      {statsReady ? (
        <>
          <dl className="dp-tax-breakdown">
            <div>
              <dt><span className="dp-tax-dot bg-sky-400" aria-hidden="true" />TVA</dt>
              <dd className="tabular-nums">{formatEuro(coverage.vatEur)}</dd>
            </div>
            <div title="17,2 % du CA HT encaissé depuis le 01/01/2023, après déduction des charges et frais perso, plus les factures émises non encaissées. Sans réintégration Urssaf ni marge, avec déduction de 2 200 € (1 200 € historiques + 1 000 € supplémentaires).">
              <dt><span className="dp-tax-dot bg-violet-400" aria-hidden="true" />CSG (17,2 %)</dt>
              <dd className="tabular-nums">{formatEuro(coverage.csg172Eur)}</dd>
            </div>
          </dl>
          <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-ink-200/60 dark:bg-white/[0.08]">
            <div
              className="bg-sky-400 dark:bg-sky-400"
              style={{ width: `${(coverage.vatEur / breakdownTotal) * 100}%` }}
              title={`TVA : ${formatEuro(coverage.vatEur)}`}
              aria-hidden
            />
            <div
              className="bg-violet-400 dark:bg-violet-400"
              style={{ width: `${(coverage.csg172Eur / breakdownTotal) * 100}%` }}
              title={`CSG (17,2 %) : ${formatEuro(coverage.csg172Eur)}`}
              aria-hidden
            />
          </div>
          <div className="dp-tax-coverage">
            <div aria-hidden="true" className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-ink-200/60 dark:bg-white/[0.08]">
              <div
                className={clsx("h-full rounded-full transition-[width] duration-500", styles.bar)}
                style={{ width: `${barWidthPct}%` }}
              />
            </div>
            <div className="dp-tax-status">
              <span>{cashEur == null && coverage.totalLiabilityEur > 0 ? "Solde indisponible" : styles.label}</span>
              <span className="tabular-nums text-right">
                {coverage.coveragePct != null ? `${formatTruncatedPctFr(coverage.coveragePct)} % couvert` : "—"}
                {coverage.shortfallPct != null && coverage.shortfallPct > 0 ? (
                  <span className="ml-1.5 font-medium text-rose-600 dark:text-rose-300">
                    · {formatTruncatedPctFr(coverage.shortfallPct)} % non couvert
                  </span>
                ) : null}
                {coverage.surplusPct != null && coverage.surplusPct > 0 ? (
                  <span className="ml-1.5 font-medium text-emerald-600 dark:text-emerald-300">
                    · +{formatTruncatedPctFr(coverage.surplusPct)} % de marge
                  </span>
                ) : null}
              </span>
            </div>
          </div>
        </>
      ) : (
        <p className="mt-3 text-xs text-ink-500 dark:text-white/45">Calcul des dettes TVA et CSG en cours…</p>
      )}
    </section>
  );
}

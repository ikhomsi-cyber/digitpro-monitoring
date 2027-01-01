"use client";

import { useMemo } from "react";
import { Landmark, Scale } from "lucide-react";
import { useDashboardDisplayFormat } from "@/components/dashboard/DashboardDisplayFormatContext";
import { PremiumIconBadge } from "@/components/ui/PremiumIconBadge";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import {
  computeTreasuryVerserSnapshot,
  TREASURY_CSG_RATE,
  TREASURY_VAT_RATE
} from "@/lib/treasury-verser";

function monthTitleShortFr(y: number, month0: number): string {
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(
    new Date(y, month0, 1)
  );
}

export function TreasuryVerserPanel({
  transactions,
  scope,
  viewYear,
  viewMonth0
}: {
  transactions: DashboardTx[];
  scope: "pro" | "personal";
  viewYear: number;
  viewMonth0: number;
}) {
  const fmt = useDashboardDisplayFormat();
  const snap = useMemo(
    () => computeTreasuryVerserSnapshot(transactions, scope, viewYear, viewMonth0),
    [transactions, scope, viewYear, viewMonth0]
  );

  const titleMonth = monthTitleShortFr(viewYear, viewMonth0);
  const csgPct = Math.round(TREASURY_CSG_RATE * 1000) / 10;
  const tvaPct = Math.round(TREASURY_VAT_RATE * 100);

  return (
    <div className="min-w-0 w-full sm:max-w-sm sm:flex-1 lg:max-w-[300px]">
      <div
        className="flex h-full min-h-0 flex-col rounded-2xl border border-violet-200/80 bg-gradient-to-b from-violet-50/60 to-white p-3 shadow-sm ring-1 ring-black/[0.02] dark:border-cyan-100/[0.10] dark:bg-[#0b3038] dark:bg-none dark:shadow-none dark:ring-cyan-100/[0.06] sm:p-3.5"
        data-private
      >
        <div className="flex items-start gap-2">
          <PremiumIconBadge icon={Scale} tone="violet" size="md" className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-800/80 dark:text-violet-200/80">
              Encaissements et versements
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink-600 dark:text-ink-300">
              Mois affiché : <span className="font-medium capitalize text-ink-800 dark:text-ink-100">{titleMonth}</span>
              <span className="text-ink-500 dark:text-ink-400">
                {" "}
                · périmètre {scope === "pro" ? "SASU" : "Privé"}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2.5 border-t border-violet-100/90 pt-3 text-[11px] leading-snug text-ink-600 dark:border-white/[0.06] dark:text-ink-300">
          <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">CA bancaire TTC</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink-900 dark:text-ink-50">
              {fmt.euro(snap.caBancaireTtc)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">CA bancaire HT</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink-900 dark:text-ink-50">
              {fmt.euro(snap.caBancaireHt)}
            </span>
          </div>
          {snap.caBancaireTtc !== snap.caEncaisseTtc && <div className="flex justify-between gap-2"><span>CA analytique TTC</span><span>{fmt.euro(snap.caEncaisseTtc)}</span></div>}
          {viewYear < 2027 && <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">CSG simulée ({csgPct} % HT)</span>
            <span className="shrink-0 font-semibold tabular-nums text-rose-800 dark:text-rose-200/90">
              {fmt.euro(snap.caBancaireHt * TREASURY_CSG_RATE)}
            </span>
          </div>}
          {viewYear >= 2027 && <p className="text-ink-500">Modèle IS 2027 : les provisions historiques restent distinctes. Solde bancaire ≠ montant distribuable.</p>}
          <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">TVA théorique ({tvaPct} % HT)</span>
            <span className="shrink-0 font-semibold tabular-nums text-rose-800 dark:text-rose-200/90">
              {fmt.euro(snap.caBancaireHt * TREASURY_VAT_RATE)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">IK (mois)</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink-800 dark:text-ink-200">
              {fmt.euro(snap.ikMois)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">NDF (mois)</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink-800 dark:text-ink-200">
              {fmt.euro(snap.ndfMois)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-ink-500 dark:text-ink-400">BNC (mois)</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink-800 dark:text-ink-200">
              {fmt.euro(snap.bncMois)}
            </span>
          </div>
          <div className="flex justify-between gap-2 border-t border-violet-100/80 pt-2 dark:border-white/[0.06]">
            <span className="font-medium text-ink-700 dark:text-ink-200">Versé ce mois</span>
            <span className="shrink-0 font-bold tabular-nums text-ink-900 dark:text-ink-50">
              {fmt.euro(snap.verseCeMois)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-ink-500 dark:text-ink-400">
              <Landmark className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
              Solde Qonto (dernier connu)
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink-900 dark:text-ink-50">
              {snap.qontoSolde != null ? fmt.euro(snap.qontoSolde) : "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { ArrowDownRight, ArrowUpRight, ShieldCheck, Wallet } from "lucide-react";
import { computeCsgCoverageMarginEur } from "@/lib/csg-remaining";
import { useDashboardDisplayFormat } from "@/components/dashboard/DashboardDisplayFormatContext";
import type { DashboardHeroStats } from "@/lib/dashboard-hero-stats";

export function RevolutBalanceHero({
  isYear = false,
  stats,
  statsReady = true
}: {
  isYear?: boolean;
  stats: DashboardHeroStats;
  statsReady?: boolean;
}) {
  const fmt = useDashboardDisplayFormat();
  const cashEur = stats.soldeQontoEur;
  const remunerationEur = cashEur == null ? null : cashEur - stats.detteTotaleDepuisDebutEur;
  const csgMarginEur = statsReady ? computeCsgCoverageMarginEur(stats) : null;
  const rewardPositive = remunerationEur == null || remunerationEur >= 0;
  const MarginIcon = csgMarginEur != null && csgMarginEur < 0 ? ArrowDownRight : ArrowUpRight;

  return (
    <section className="dp-cash" aria-labelledby="dp-cash-heading" data-private>
      <div className="dp-cash-body">
        <div className="dp-cash-label">
          <span className="dp-cash-icon"><Wallet size={19} aria-hidden="true" /></span>
          <h2 id="dp-cash-heading">Trésorerie en compte</h2>
        </div>
        <p className="dp-cash-amount">{cashEur == null ? "—" : fmt.euro(cashEur)}</p>
        <div className="dp-cash-caption">
          <span><span aria-hidden="true" /> Solde du compte professionnel</span><span>EUR</span>
        </div>
      </div>
      <dl className="dp-cash-breakdown">
        <div>
          <dt><ShieldCheck size={16} aria-hidden="true" /><span>{isYear ? "Solde hors IS · CSG 9,7 %" : rewardPositive ? "Rémunération à verser" : "Dette nette"}</span></dt>
          <dd data-negative={!rewardPositive}>
            <span aria-busy={!statsReady}>{statsReady ? remunerationEur == null ? "—" : fmt.euro(isYear ? remunerationEur : Math.abs(remunerationEur)) : <span aria-label="Calcul en cours">—</span>}</span>
          </dd>
        </div>
        <div>
          <dt><MarginIcon size={16} aria-hidden="true" /><span>{isYear ? "Hors IS · CSG 17,2 %" : "À 17,2 %"}</span></dt>
          <dd data-negative={csgMarginEur != null && csgMarginEur < 0}>
            <span aria-busy={!statsReady}>{statsReady ? csgMarginEur == null ? "—" : fmt.euroExact(csgMarginEur) : <span aria-label="Calcul en cours">—</span>}</span>
          </dd>
        </div>
      </dl>
    </section>
  );
}

"use client";

import { useEffect, useMemo, useRef } from "react";
import { dashboardInsightCard } from "@/lib/dashboard-surfaces";
import { filterPiloteExpenses, type PiloteMonth } from "@/lib/pilote";
import { useDashboardDisplayFormat } from "./DashboardDisplayFormatContext";

export function PiloteTaxHistory({ months }: { months: PiloteMonth[] }) {
  const fmt = useDashboardDisplayFormat();
  const scroll = useRef<HTMLDivElement>(null);
  const years = useMemo(() => {
    const totals = new Map<string, number>();
    for (const month of months) {
      const year = month.month.slice(0, 4);
      totals.set(year, (totals.get(year) ?? 0) + Math.round(filterPiloteExpenses(month, "taxes").expenses * 100));
    }
    return [...totals].sort(([a], [b]) => a.localeCompare(b));
  }, [months]);
  const first = years[0]?.[0];
  const latest = years.at(-1)?.[0];
  const totalCents = years.reduce((sum, [, amount]) => sum + amount, 0);
  const max = Math.max(1, ...years.map(([, cents]) => cents));
  useEffect(() => {
    const chart = scroll.current;
    if (chart) chart.scrollLeft = chart.scrollWidth - chart.clientWidth;
  }, [latest, fmt.dummy]);
  return <section className={dashboardInsightCard} aria-label="Historique des impôts payés">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">Impôts payés par année</h3>
        <p className="mt-1 text-xs text-ink-500 dark:text-white/60">Dépenses classées « Impôts » dans Pilote, sur tout l’historique importé.</p>
      </div>
      {!fmt.dummy && first ? (
        <dl className="min-w-0 max-w-full rounded-xl border border-[var(--dp-line)] bg-[var(--dp-accent-soft)] px-3 py-2">
          <dt className="text-xs font-medium text-[var(--dp-muted)]">Total depuis le début</dt>
          <dd className="mt-0.5 break-words text-xl font-semibold tabular-nums tracking-tight text-[var(--dp-accent)]">
            {fmt.euroExact(totalCents / 100)}
          </dd>
          <dd className="text-[11px] tabular-nums text-[var(--dp-muted)]">{first === latest ? first : `${first}–${latest}`}</dd>
        </dl>
      ) : null}
    </div>
    {fmt.dummy ? <p className="mt-3 text-xs text-ink-500 dark:text-white/60">Graphique masqué.</p> : !first ? (
      <p className="mt-3 text-xs text-ink-500 dark:text-white/60">Aucun historique importé.</p>
    ) : <div ref={scroll} className="mt-4 overflow-x-auto pb-2" tabIndex={0} aria-label="Faire défiler les années">
      <ul className="flex min-w-max gap-2">
        {years.map(([year, cents]) => <li key={year} className="flex min-w-[4.5rem] flex-1 flex-col items-center justify-end gap-2 px-1 tabular-nums">
          <span className="whitespace-nowrap text-xs font-medium">{fmt.euro(cents / 100)}</span>
          <span aria-hidden="true" className={`w-8 rounded-t-md ${year === latest ? "bg-emerald-500" : "bg-emerald-500/40"}`} style={{ height: Math.max(2, cents / max * 104) }} />
          <span className="text-xs text-ink-500 dark:text-white/60">{year}</span>
        </li>)}
      </ul>
    </div>}
  </section>;
}

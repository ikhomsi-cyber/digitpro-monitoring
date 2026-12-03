import type { DashboardHeroStats } from "@/lib/dashboard-hero-stats";

type CsgCoverageStats = Pick<DashboardHeroStats,
  "soldeQontoEur" | "csgComparaison172Eur" | "detteTvaDepuisDebutEur"
>;

/** Marge après réserve CSG à 17,2 % et TVA. Une valeur négative indique un manque. */
export function computeCsgCoverageMarginEur(stats: CsgCoverageStats): number | null {
  if (stats.soldeQontoEur == null) return null;
  const shortfallCents = Math.round(
    (stats.csgComparaison172Eur + stats.detteTvaDepuisDebutEur - stats.soldeQontoEur) * 100
  );
  return shortfallCents === 0 ? 0 : -shortfallCents / 100;
}

/** Reste global à financer dans le scénario CSG à 17,2 %, TVA comprise. */
export function computeCsgRemainingEur(stats: CsgCoverageStats): number | null {
  const margin = computeCsgCoverageMarginEur(stats);
  return margin == null ? null : Math.max(0, -margin);
}

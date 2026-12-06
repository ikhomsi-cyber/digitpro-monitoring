export type TaxLiabilityCoverageTone = "green" | "orange" | "red" | "neutral";

/** Troncature vers 0 à 2 décimales (pas d’arrondi). */
export function truncatePctTwoDecimals(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0;
  return Math.trunc(ratio * 10_000) / 100;
}

export function formatTruncatedPctFr(pct: number): string {
  if (!Number.isFinite(pct)) return "0,00";
  return pct.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export type TaxLiabilityCoverage = {
  totalLiabilityEur: number;
  vatEur: number;
  csg172Eur: number;
  coveragePct: number | null;
  /** Part des dettes non couverte par la trésorerie (0 si excédent). */
  shortfallPct: number | null;
  /** Marge de trésorerie au-delà des dettes (0 si insuffisant). */
  surplusPct: number | null;
  coverageTone: TaxLiabilityCoverageTone;
};

/** Provision du tableau de bord : TVA restante + scénario CSG à 17,2 %. */
export function computeTaxLiabilityCoverage({
  cashEur,
  vatEur,
  csg172Eur
}: {
  cashEur: number | null;
  vatEur: number;
  csg172Eur: number;
}): TaxLiabilityCoverage {
  const vatCents = Math.round(Math.max(0, vatEur) * 100);
  const csgCents = Math.round(Math.max(0, csg172Eur) * 100);
  const total = (vatCents + csgCents) / 100;
  const cash = cashEur == null ? null : Math.max(0, cashEur);

  let coveragePct: number | null = null;
  let shortfallPct: number | null = null;
  let surplusPct: number | null = null;
  let coverageTone: TaxLiabilityCoverageTone = "neutral";

  if (total > 0 && cash != null) {
    const coverageRatio = (cash / total) * 100;
    coveragePct = truncatePctTwoDecimals(cash / total);
    if (cash < total) {
      shortfallPct = truncatePctTwoDecimals((total - cash) / total);
    } else if (cash > total) {
      surplusPct = truncatePctTwoDecimals((cash - total) / total);
    }
    if (coverageRatio > 120) coverageTone = "green";
    else if (coverageRatio >= 100) coverageTone = "orange";
    else coverageTone = "red";
  }

  return {
    totalLiabilityEur: total,
    vatEur: vatCents / 100,
    csg172Eur: csgCents / 100,
    coveragePct,
    shortfallPct,
    surplusPct,
    coverageTone
  };
}

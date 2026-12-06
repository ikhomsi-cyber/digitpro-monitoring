import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaxLiabilityCard } from "@/components/dashboard/TaxLiabilityCard";
import { computeCsgCoverageMarginEur } from "@/lib/csg-remaining";
import { computeTaxLiabilityCoverage } from "@/lib/tax-liability";

describe("Dettes fiscales : TVA et CSG à 17,2 %", () => {
  it("affiche un seul taux et recalcule la part couverte sur le même total", () => {
    const html = renderToStaticMarkup(createElement(TaxLiabilityCard, {
      cashEur: 600, vatEur: 200, csg172Eur: 800, statsReady: true,
      formatEuro: (n) => `${n} €`
    }));
    expect(html).toContain("1000 €");
    expect(html).toContain("CSG (17,2 %)");
    expect(html).toContain("60,00 % couvert");
    expect(html).toContain("40,00 % non couvert");
    expect(html).not.toContain("9,7 %");
    expect(html).not.toContain("hors total");
    expect(html).toContain("width:80%");
  });

  it("donne un solde cohérent avec le manque affiché dans la tuile 17,2 %", () => {
    const stats = { soldeQontoEur: 602.23, detteTvaDepuisDebutEur: 203.19, csgComparaison172Eur: 801.31 };
    const coverage = computeTaxLiabilityCoverage({
      cashEur: stats.soldeQontoEur, vatEur: stats.detteTvaDepuisDebutEur, csg172Eur: stats.csgComparaison172Eur
    });
    expect(coverage.totalLiabilityEur).toBe(1004.50);
    expect(computeCsgCoverageMarginEur(stats)).toBe(-402.27);
    expect(coverage.coverageTone).toBe("red");
  });

  it("distingue un solde inconnu d’un solde à zéro", () => {
    expect(computeTaxLiabilityCoverage({ cashEur: null, vatEur: 200, csg172Eur: 800 }).coveragePct).toBeNull();
    expect(computeTaxLiabilityCoverage({ cashEur: 0, vatEur: 200, csg172Eur: 800 }).coveragePct).toBe(0);
  });
});

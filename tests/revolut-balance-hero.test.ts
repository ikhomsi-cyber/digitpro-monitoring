import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RevolutBalanceHero } from "@/components/dashboard/RevolutBalanceHero";
import { useDashboardDisplayFormat } from "@/components/dashboard/DashboardDisplayFormatContext";
import type { DashboardHeroStats } from "@/lib/dashboard-hero-stats";

function render(soldeQontoEur: number | null, statsReady = true) {
  const stats = {
    soldeQontoEur,
    detteTotaleDepuisDebutEur: 600,
    csgComparaison172Eur: 700,
    detteTvaDepuisDebutEur: 200
  } as DashboardHeroStats;
  return renderToStaticMarkup(createElement(RevolutBalanceHero, { stats, statsReady }));
}

function formattedEuro(value: number, exact = false) {
  function Example() {
    const fmt = useDashboardDisplayFormat();
    return exact ? fmt.euroExact(value) : fmt.euro(value);
  }
  return renderToStaticMarkup(createElement(Example));
}

describe("tuile de couverture CSG 17,2 %", () => {
  it("affiche l’excédent après les deux réserves sans modifier la tuile 9,7 %", () => {
    const html = render(1234.56);
    expect(html).toContain("Excédent disponible · CSG 17,2 %");
    expect(html).toContain(formattedEuro(334.56, true));
    expect(html).toContain("hors IR et autres échéances");
    expect(html).toContain("Rémunération à verser");
    expect(html).toContain(formattedEuro(634.56));
  });

  it("conserve le reste à couvrir en cas de manque", () => {
    const html = render(800);
    expect(html).toContain("Reste à couvrir · CSG 17,2 %");
    expect(html).toContain(formattedEuro(100));
    expect(html).not.toContain("Excédent disponible");
  });

  it("distingue la couverture exacte, le solde inconnu et le chargement", () => {
    expect(render(900.01)).toContain(formattedEuro(0.01, true));
    expect(render(900)).toContain("Réserve couverte · CSG 17,2 %");
    expect(render(null)).toMatch(/aria-busy="false">—<\/span>/);
    expect(render(1234.56, false)).toContain('aria-label="Calcul en cours"');
    expect(render(1234.56, false)).not.toContain("Excédent disponible");
  });
});

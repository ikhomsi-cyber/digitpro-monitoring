import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardDummyDataProvider } from "@/components/dashboard/DashboardDisplayFormatContext";
import { PiloteTaxHistory } from "@/components/dashboard/PiloteTaxHistory";
import { formatEur } from "@/lib/format";
import type { PiloteGroup, PiloteMonth } from "@/lib/pilote";

function month(month: string, taxes: number, food: number): PiloteMonth {
  function category(name: string, expenses: number): PiloteGroup {
    const row = { name, expenses, income: 0, count: 1, children: [] };
    return { ...row, children: [row] };
  }
  return {
    month, expenses: taxes + food, income: 0, balance: -(taxes + food), count: 2,
    categories: [category("Impôts", taxes), category("Alimentation", food)],
    incomeCategories: []
  };
}

function render(months: PiloteMonth[], masked = false) {
  return renderToStaticMarkup(createElement(DashboardDummyDataProvider, {
    active: masked,
    children: createElement(PiloteTaxHistory, { months })
  }));
}

describe("Pilote tax history total", () => {
  const months = [
    month("2026-03", 123.39, 72.11),
    month("2024-12", 205.46, 1_119.99),
    month("2026-01", 31.18, 12.02)
  ];

  it("adds only tax expenses from every imported year, to the cent", () => {
    const html = render(months);
    const total = html.match(/<dl\b[^>]*>.*?<\/dl>/)?.[0] ?? "";
    expect(total).toContain("Total depuis le début");
    expect(total).toContain(formatEur(360.03));
    expect(total).toContain("2024–2026");
    expect(html).toContain(formatEur(205.46));
    expect(html).toContain(formatEur(154.57));
  });

  it("does not expose the cumulative or yearly figures while masked", () => {
    const html = render(months, true);
    expect(html).toContain("Graphique masqué");
    expect(html).not.toContain("Total depuis le début");
    expect(html).not.toContain(formatEur(360.03));
    expect(html).not.toContain(formatEur(205.46));
    expect(html).not.toContain(formatEur(154.57));
  });

  it("shows that the history is empty rather than implying a known zero", () => {
    const html = render([]);
    expect(html).toContain("Aucun historique importé");
    expect(html).not.toContain("Total depuis le début");
  });
});

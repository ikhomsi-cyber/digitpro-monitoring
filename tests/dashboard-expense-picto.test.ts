import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardExpensePicto } from "@/components/dashboard/DashboardExpensePicto";
import { COMPTA_ADMIN_BUCKET_LABEL } from "@/lib/expense-category-map";

describe("Pastille Dépenses du Dashboard", () => {
  it.each([
    [COMPTA_ADMIN_BUCKET_LABEL, "📊"], ["BNC", "💼"], ["Urssaf", "🏛️"],
    ["ANCV", "📦"], ["CESU", "👶"], ["Loyer", "🏠"], ["Autres", "📦"],
    ["NDF", "🧾"], ["Indemnités kilométriques", "🚗"]
  ])("conserve le pictogramme d’origine pour %s", (category, emoji) => {
    const html = renderToStaticMarkup(createElement(DashboardExpensePicto, { category }));
    expect(html).toContain(emoji);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("h-9 w-9");
    expect(html).toContain("rounded-full");
    expect(html).not.toContain("<svg");
  });

  it("conserve l’état sélectionné de la pastille dans le graphique", () => {
    expect(renderToStaticMarkup(createElement(DashboardExpensePicto, { category: "CESU", selected: true })))
      .toContain("border-rose-400 bg-rose-100");
  });
});

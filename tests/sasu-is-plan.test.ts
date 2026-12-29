import { describe, expect, it } from "vitest";
import { parseBudgetImport, allocateIsBudget, parseBudgetTracking, computeIsPlan, defaultIsSettings, estimateCorporateTaxCents, isoDateParis, parseIsSettings } from "../src/lib/sasu-is-plan";

const input = {
  dates: ["2026-12-30", "2027-01-04", "2027-01-05", "2027-02-01", "2027-02-02", "2028-01-10"],
  commuteDates: new Set(["2027-01-04", "2027-02-02", "2026-01-03"]),
  extraKmByMonth: { "2027-01": 100, "2027-02": 200 },
  ndfRecorded: 80, fallbackTjm: 1000, ratePeriods: [], includePlanned: false,
  today: "2027-01-10",
  settings: { ...defaultIsSettings, hiway: 100, bulletin: 0, loyer: 0, ndf: 200, ik: 100 }
};

describe("plan SASU IS 2027", () => {
  it("affecte d'abord les fixes puis les frais, sans compter deux fois les budgets", () => {
    const plan = computeIsPlan(input);
    expect(plan.fixed).toBe(1200);
    expect(plan.observedIk).toBe(100.3);
    expect(plan.ik).toBe(100.3);
    expect(plan.ndf).toBe(200);
    expect(plan.days[0]?.fixedCovered).toBe(1000);
    expect(plan.days[0]?.expenseCovered).toBe(0);
    expect(plan.days[1]?.expenseCovered).toBe(300.3);
    expect(plan.coverageDate).toBe("2027-01-05");
    expect(plan.afterIs).toBe(374.77);
  });

  it("isole 2027, déduplique les dates et n'inclut le futur qu'en scénario", () => {
    const current = computeIsPlan({ ...input, dates: [...input.dates, "2027-01-04"] });
    expect(current.revenue).toBe(2000);
    const projected = computeIsPlan({ ...input, includePlanned: true });
    expect(projected.revenue).toBe(4000);
    expect(projected.days.filter(d => d.planned).map(d => d.date)).toEqual(["2027-02-01", "2027-02-02"]);
    expect(projected.observedIk).toBeGreaterThan(current.observedIk);
  });

  it("applique les TJM d’Activité par mois et distingue les hypothèses saisies de zéro", () => {
    const plan = computeIsPlan({ ...input, includePlanned: true, ratePeriods: [
      { clientName: "Client", startDate: "2027-02-01", endDate: null, tjmHt: 1430 },
      { clientName: "Client", startDate: "2027-01-01", endDate: "2027-01-31", tjmHt: 1230 }
    ] });
    expect(plan.revenue).toBe(5320);
    expect(plan.incomplete).toContain("brut");
    expect(plan.incomplete).not.toContain("loyer");
  });

  it("ne met pas de bénéfice en poche lorsque les charges ne sont pas couvertes", () => {
    const plan = computeIsPlan({ ...input, dates: ["2027-01-04"] });
    expect(plan.coverageDate).toBeNull();
    expect(plan.remaining).toBe(500.3);
    expect(plan.netIllustrative).toBe(0);
    expect(plan.extraDays).toBe(1);
  });

  it("applique les taux d’IS par tranche et la date de Paris", () => {
    expect(estimateCorporateTaxCents(5_000_000, false)).toBe(1_250_000);
    expect(estimateCorporateTaxCents(5_000_000, true)).toBe(825_000);
    expect(estimateCorporateTaxCents(-500, true)).toBe(0);
    expect(isoDateParis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("ne transforme ni un champ inconnu ni une valeur invalide en charge prouvée", () => {
    const s = parseIsSettings({ brut: null, patronales: -20, cesu: 0, reducedIs: "true", loyer: 290 });
    expect(s).toMatchObject({ brut: null, patronales: null, cesu: 0, reducedIs: false, loyer: 290 });
  });
});

describe("couverture des réserves", () => {
  const targets = { essentiels: 1200, frais: 1000, avantages: 500, marge: 300 };
  it("affecte les recettes dans l'ordre et réduit le disponible des dépenses partielles", () => {
    const budget = allocateIsBudget(1750, targets, { essentiels: { spent: 400, closed: false } });
    expect(budget.groups.map(g => [g.funded, g.balance])).toEqual([[1200, 800], [550, 550], [0, 0], [0, 0]]);
    expect(budget.remaining).toBe(1250);
  });
  it("vide la jauge et réaffecte le solde d'une réserve clôturée sans effacer le payé", () => {
    const budget = allocateIsBudget(1750, targets, { essentiels: { spent: 400, closed: true } });
    expect(budget.groups.map(g => [g.target, g.funded, g.balance])).toEqual([[400, 400, 0], [1000, 1000, 1000], [500, 350, 350], [300, 0, 0]]);
    expect(budget.remaining).toBe(450);
  });
  it("conserve un dépassement plutôt que de déclarer la dépense intégralement financée", () => {
    const budget = allocateIsBudget(1300, targets, { essentiels: { spent: 1400, closed: true } });
    expect(budget.groups[0]).toMatchObject({ funded: 1300, balance: 0, toFund: 100, overrun: 200 });
  });
  it("restaure des saisies valables sans accepter un solde négatif", () => {
    expect(parseBudgetTracking({ frais: { spent: -100, closed: true }, marge: { spent: 10, closed: true } })).toEqual({ marge: { spent: 10, closed: true } });
  });
});

it("importe seulement les valeurs locales valides sans changer le suivi des dépenses", () => {
  expect(parseBudgetImport({settings:{brut:4100,marge:1500,cesu:0,ndf:-1,unknown:1},tracking:{},fixedBreakdown:{bank:99,unknown:300}})).toEqual({settings:{brut:4100,marge:1500,cesu:0},fixedBreakdown:{bank:99}});
  expect(parseBudgetImport({settings:{ndf:-1}})).toBeNull();
});

import { isReceiptsHt, reserveForecast } from "../src/lib/sasu-is-plan";
it("réserve les encaissements nets à la date bancaire sans anticiper les factures", () => {
  const tx = { id:"x", company:"Test", label:"Virement", category:"Chiffre d’affaires", amount:1200, date:"2027-01-29" };
  expect(isReceiptsHt([tx, {...tx, amount:-120}, {...tx, scope:"personal"}, {...tx, label:"[en cours] Test"},
    {...tx, date:"2026-12-30"}, {...tx, date:"2027-02-01"}], "2027-01-31")).toBe(900);
  expect(isReceiptsHt([tx], "2026-12-31")).toBe(0);
});
it("déduit le déjà payé et l’IS une fois avant de financer les essentiels", () => {
  const targets = { essentiels:1000, frais:500, avantages:100, marge:100 };
  const b = reserveForecast(1250,targets,{ frais:{spent:200,closed:false} },150);
  expect(b.groups.map(g=>g.balance)).toEqual([900,0,0,0]);
  expect(b.priority?.key).toBe("essentiels");
  expect(b.remaining).toBe(600);
  expect(reserveForecast(2000,targets,{},150).unallocated).toBe(150);
  expect(reserveForecast(50,targets,{},150).taxGap).toBe(100);
});

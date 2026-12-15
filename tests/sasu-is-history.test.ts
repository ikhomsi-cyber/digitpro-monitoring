import { describe, expect, it } from "vitest";
import { estimateSasuIsHistory, readHiwayIkForecast } from "../src/lib/sasu-is-history";
import type { DashboardTx } from "../src/lib/dashboard-metrics";

let next = 0;
const tx = (date: string, label: string, amount: number, patch: Partial<DashboardTx> = {}): DashboardTx =>
  ({ id: String(next++), date, label, amount, category: "Autres", scope: "pro", company: "Compte Pro",
    importFormat: "qonto", ...patch });

function period(year: number, months: number) {
  return Array.from({ length: months }, (_, i) => {
    const m = `${year}-${String(i+1).padStart(2, "0")}`;
    return [
      tx(`${m}-03`, "Facture client", 12000),
      tx(`${m}-10`, "Virement note de frais", -400),
      tx(`${m}-17`, "Indemnités kilométriques", -500)
    ];
  }).flat();
}

describe("historique SASU IS", () => {
  it("annualise les mois Qonto pro observés des deux années, sans mois ouvert, doublons ni avances perso", () => {
    const result = estimateSasuIsHistory([
      ...period(2025, 12), ...period(2026, 12),
      tx("2026-03-10", "Virement note de frais · référence CSV", -400),
      tx("2026-04-04", "Remboursement NDF ENGIE", -160),
      tx("2026-05-04", "Indemnités kilométriques", 500, { scope: "personal", importFormat: "bankin" }),
      tx("2026-06-05", "Virement note de frais", -1200, { scope: "personal" }),
      tx("2026-06-07", "Repas client", -100),
      tx("2026-06-10", "NDF", -700, { scope: "pro", importFormat: "generic" }),
      tx("2027-01-05", "Virement note de frais", -500),
    ], "2026-12-15");
    expect(result.ndf).toEqual({ annual: 4800, monthly: 400, months: 23, years: [2025, 2026] });
    expect(result.ik?.annual).toBe(6000);
  });

  it("ne multiplie pas les achats annuels et écarte les historiques trop courts", () => {
    expect(estimateSasuIsHistory(period(2025, 5), "2026-12-15")).toEqual({});
    const history = estimateSasuIsHistory([
      ...period(2025, 12), ...period(2026, 11),
      tx("2025-11-12", "CESU", -2100), tx("2025-07-12", "ANCV", -510, { category: "ANCV", categoryManual: true }),
      tx("2026-11-12", "CESU", -4000)
    ], "2026-12-15");
    expect(history.cesu).toMatchObject({ annual: 2100, months: 12, years: [2025] });
    expect(history.ancv?.annual).toBe(510);
  });

  it("inclut les mois observés sans remboursement sans confondre avec des mois absents", () => {
    const rows = period(2026, 6);
    rows[1] = tx("2026-01-10", "Abonnement", -125);
    expect(estimateSasuIsHistory(rows, "2026-12-15").ndf).toMatchObject({ annual: 4000, months: 6 });
  });
});

describe("instantané IK Hiway", () => {
  const snapshot = JSON.stringify({ owner: "owner@example.test", periods: [
    { year: 2025, months: 12, cents: 360000 },
    { year: 2026, months: 10, cents: 520000 }
  ] });
  it("annualise les seuls mois renseignés, en centimes", () => {
    expect(readHiwayIkForecast(snapshot, "Owner@example.test", true)).toEqual({
      source: "Hiway", annual: 4800, monthly: 400, months: 22, years: [2025, 2026]
    });
  });
  it("masque les données sans compte propriétaire et en démo", () => {
    expect(readHiwayIkForecast(snapshot, "other@example.test", true)).toBeUndefined();
    expect(readHiwayIkForecast(snapshot, "owner@example.test", false)).toBeUndefined();
    expect(readHiwayIkForecast(snapshot, undefined, true)).toBeUndefined();
  });
  it("ignore une configuration invalide", () => {
    expect(readHiwayIkForecast("{}", "owner@example.test", true)).toBeUndefined();
    expect(readHiwayIkForecast(snapshot.replace("360000", "-1"), "owner@example.test", true)).toBeUndefined();
  });
});

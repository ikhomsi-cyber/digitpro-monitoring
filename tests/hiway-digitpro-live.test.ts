import { describe, expect, it } from "vitest";
import { buildHiwayDigitProWorkspace, parisCalendarDate } from "@/lib/hiway-digitpro-live";
import { parseHiwayWorkspacePayload } from "@/lib/hiway-workspace-data";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import type { HiwayInvoice } from "@/lib/gmail/hiway-invoice-parser";
const now = new Date("2026-12-19T15:00:00Z");
const tx = (id: string, value: Partial<DashboardTx>): DashboardTx => ({
  id, date: "2026-12-09", label: "Operation", category: "Autres", amount: -10, scope: "pro", company: "Qonto", ...value
});
const invoice = (values: Partial<HiwayInvoice>): HiwayInvoice => ({
  id: "mail1", date: "2026-12-01", subject: "Facture F5001", amountEur: 600, amountKind: "HT",
  client: "Client projet", billedDays: null, tjmHtEur: null, dueDate: "2026-12-31", ...values
});
describe("DigitPro data in the Hiway workspace", () => {
  it("isolates pro accounting while explicitly tagged personal advances are separately disclosed", () => {
    const input = {
      year: 2026, now,
      transactions: [
        tx("r", { label: "Encaissement client", amount: 480, category: "Chiffre d’affaires", balance: 2275 }),
        tx("n", { label: "Virement NDF", amount: -100, category: "NDF", categoryManual: true }),
        tx("ik", { label: "Virement IK", amount: -80, category: "Indemnités kilométriques", categoryManual: true }),
        tx("bnc", { label: "BNC décembre", amount: -200, category: "BNC" }),
        tx("secret", { label: "Libellé privé ne jamais publier", scope: "personal", amount: -999 }),
        tx("later", { label: "Paiement futur", date: "2026-12-20", amount: 50000, category: "Chiffre d’affaires" })
      ],
      invoices: [
        invoice({}), invoice({ id: "dup" }),
        invoice({ id: "unknown", subject: "Facture F5002", amountEur: 555, amountKind: "inconnu" }),
        invoice({ id: "other", subject: "Facture F5003", date: "2026-11-02", amountEur: 720, amountKind: "TTC" })
      ],
      advances: [
        tx("a", { label: "Avance pro", scope: "personal", categoryManual: true, category: "NDF DigitPro", amount: -45 }),
        tx("u", { label: "Dépense sans tag", scope: "personal", amount: -60 })
      ]
    };
    const result = parseHiwayWorkspacePayload(buildHiwayDigitProWorkspace(input));
    expect(result?.recap).toMatchObject({ cashEur: 2275, collectionReceivedEur: 480, revenueHtEur: 1200, remunerationEur: 200, expensesEur: 180 });
    expect(result?.recap?.collectionRatePct).toBeUndefined();
    expect(result?.recap?.availableRemunerationEur).toBeUndefined();
    expect(result?.recap?.incomeTaxEur).toBeUndefined();
    expect(result?.modules?.transactions?.rows).toHaveLength(4);
    expect(result?.modules?.factures?.rows).toHaveLength(3);
    expect(result?.modules?.["indemnites-kilometriques"]?.rows).toHaveLength(1);
    expect(result?.modules?.["notes-de-frais"]?.rows.map(r => r.libelle).sort()).toEqual(["Avance pro", "Virement NDF"]);
    expect(result?.timeline?.at(-1)).toMatchObject({ month: "2026-12", revenueEur: 600, remunerationEur: 200 });
    expect(JSON.stringify(result)).not.toMatch(/Libellé privé|Dépense sans tag|Paiement futur/);
  });
  it("does not turn a source failure into a zero balance or empty verified module", () => {
    const result = buildHiwayDigitProWorkspace({ year: 2026, now, transactions: null, advances: null, invoices: [invoice({})] });
    expect(result.recap?.revenueHtEur).toBe(600);
    expect(result.recap?.cashEur).toBeUndefined();
    expect(result.recap?.expensesEur).toBeUndefined();
    expect(result.modules?.transactions).toBeUndefined();
    expect(result.modules?.["notes-de-frais"]).toBeUndefined();
  });
  it("bounds reports to the Paris civil day and never reuses current fiscal reserves for a past year", () => {
    expect(parisCalendarDate(new Date("2026-12-31T23:15:00Z"))).toBe("2027-01-01");
    const result = buildHiwayDigitProWorkspace({ year: 2025, now, transactions: [
      tx("old", { date: "2025-01-02", balance: 80 }),
      tx("new", { date: "2026-01-02", balance: 130 })
    ], invoices: [] });
    expect(result.recap?.cashEur).toBe(80);
    expect(result.recap?.obligationsEur).toBeUndefined();
    expect(result.recap?.revenueHtEur).toBeUndefined();
    expect(result.modules?.transactions?.rows).toHaveLength(1);
  });
});

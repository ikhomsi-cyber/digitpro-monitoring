import { describe, expect, it } from "vitest";
import { parseHiwayWorkspacePayload } from "@/lib/hiway-workspace-data";
const payload = {
  status: "ready", source: "digitpro", year: 2026,
  recap: { expensesEur: null, cashEur: 0 }, timeline: [{ month: "2026-01", revenueEur: 0 }],
  modules: { factures: { columns: [{ key: "date", label: "Date" }], rows: [{ date: "2026-01-02" }] } }
};
describe("Hiway live response", () => {
  it("distinguishes real zero from missing data", () => {
    expect(parseHiwayWorkspacePayload(payload)?.recap).toEqual({ cashEur: 0, expensesEur: null });
    expect(parseHiwayWorkspacePayload(payload)?.timeline?.[0]?.expensesEur).toBeUndefined();
  });
  it("rejects foreign source files and former caches that masquerade as live results", () => {
    for (const source of ["hiway-snapshot", "hiway-export", "hiway-email-cache", undefined]) {
      expect(parseHiwayWorkspacePayload({ ...payload, source })).toBeNull();
    }
  });
  it("rejects inconsistent periods and columns", () => {
    expect(parseHiwayWorkspacePayload({ ...payload, timeline: [{ month: "2025-01" }] })).toBeNull();
    expect(parseHiwayWorkspacePayload({ ...payload, timeline: [{ month: "2026-01" }, { month: "2026-01" }] })).toBeNull();
    expect(parseHiwayWorkspacePayload({ ...payload, modules: { factures: { columns: [{ key: "date", label: "Date" }], rows: [{ invalid: "x" }] } } })).toBeNull();
  });
});

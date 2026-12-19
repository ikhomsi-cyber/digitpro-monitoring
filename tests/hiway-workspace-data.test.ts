import { describe, expect, it } from "vitest";
import { parseHiwayWorkspacePayload, parseHiwayWorkspaceSnapshot } from "@/lib/hiway-workspace-data";

const legal = { status: "ready", source: "hiway-snapshot", year: 2026, updatedAt: "2026-12-19T18:50:00Z",
  recap: { expensesEur: null, cashEur: 0 }, timeline: [{ month: "2026-01", revenueEur: 0, cashEur: null }],
  modules: { factures: { columns: [{ key: "date", label: "Date" }], rows: [{ date: "2026-12-01" }] } } };
const parse = (...years: unknown[]) => parseHiwayWorkspaceSnapshot({ version: 1, years });
describe("Hiway workspace payload", () => {
  it("preserves actual zero and does not fill unavailable amounts", () => {
    expect(parse(legal)?.years[0]?.recap).toEqual({ cashEur: 0, expensesEur: null });
    expect(parse(legal)?.years[0]?.timeline?.[0]?.expensesEur).toBeUndefined();
  });
  it("rejects duplicated and out-of-scope periods", () => {
    expect(parse(legal, legal)).toBeNull();
    expect(parse({ ...legal, timeline: [{ month: "2025-01" }] })).toBeNull();
    expect(parse({ ...legal, timeline: [{ month: "2026-01" }, { month: "2026-01" }] })).toBeNull();
  });
  it("rejects unknown modules, table fields, prototype keys and non-finite amounts", () => {
    expect(parse({ ...legal, modules: { bad: {} } })).toBeNull();
    expect(parse({ ...legal, recap: { expensesEur: Infinity } })).toBeNull();
    expect(parse({ ...legal, modules: { factures: { columns: [{ key: "date", label: "Date" }], rows: [{ bad: "x" }] } } })).toBeNull();
    expect(parse({ ...legal, modules: { factures: { columns: [{ key: "constructor", label: "Date" }], rows: [] } } })).toBeNull();
  });
  it("cannot pass off email cache as a portal export", () => {
    expect(parse({ ...legal, source: "hiway-email-cache" })).toBeNull();
    expect(parseHiwayWorkspacePayload({ status: "disconnected", year: 2026 })).toEqual({ status: "disconnected", year: 2026 });
  });
});

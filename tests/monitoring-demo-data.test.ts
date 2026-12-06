import { describe, expect, it } from "vitest";
import { getMonitoringDemoTransactions, MONITORING_DEMO_CASH_EUR } from "@/lib/mock-data";

describe("monitoring preview data", () => {
  it("provides unique synthetic movements and month-by-month context without future dates", () => {
    const records = getMonitoringDemoTransactions(new Date("2026-12-06T16:00:00Z"));
    expect(MONITORING_DEMO_CASH_EUR).toBeGreaterThan(0);
    expect(new Set(records.map(record => record.id)).size).toBe(records.length);
    expect(records.every(record => record.id.startsWith("mock_") && record.date <= "2026-12-06")).toBe(true);
    expect(new Set(records.map(record => record.date.slice(0, 7))).size).toBe(12);
    expect(records.some(record => record.amount < 0)).toBe(true);
    expect(records.some(record => record.amount > 0)).toBe(true);
  });
});

import { z } from "zod";

export const HIWAY_MODULE_MAX_ROWS = 2500;

const label = z.string().trim().min(1).max(500);
const amount = z.number().finite().max(1e10).min(-1e10);
const money = amount.nullish();
const day = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });
const month = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
const year = z.number().int().min(2000).max(2099);
const columnKey = z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).refine(
  (key) => key !== "constructor" && key !== "prototype"
);
export const hiwayModuleKeys = [
  "transactions", "virements", "cartes", "justificatifs", "factures", "devis", "clients",
  "services", "notes-de-frais", "indemnites-kilometriques", "patrimoine", "documents", "pilotage"
] as const;
const entry = z.object({
  id: label,
  label,
  date: day.nullish(),
  dueDate: day.nullish(),
  amountEur: money,
  status: label.nullish()
});
const moduleSchema = z.object({
  columns: z.array(z.object({ key: columnKey, label })).min(1).max(16),
  rows: z.array(z.record(columnKey, z.union([z.string().max(500), amount, z.null()]))).max(HIWAY_MODULE_MAX_ROWS),
  coverage: label.optional(),
  updatedAt: timestamp.optional()
}).superRefine(({ columns, rows }, ctx) => {
  const keys = new Set(columns.map(({ key }) => key));
  if (keys.size !== columns.length || rows.some((row) => Object.keys(row).some((key) => !keys.has(key)))) {
    ctx.addIssue({ code: "custom", message: "Invalid table columns" });
  }
});
const recap = z.object({
  cashEur: money, revenueHtEur: money, expensesEur: money, invoicesOpenCount: money,
  tasksOpenCount: money, remunerationEur: money, collectionRatePct: money,
  securityRatePct: money, remainingSpendEur: money, categorizedCount: money, incomeTaxEur: money,
  availableRemunerationEur: money, projectedRevenueHtEur: money, yearOnYearRevenuePct: money,
  yearOnYearRemunerationPct: money, cashMonthChangePct: money, currentMonthRevenueHtEur: money,
  collectionReceivedEur: money, collectionBilledEur: money, overdueInvoicesCount: money,
  securedEur: money, obligationsEur: money, operatingReserveEur: money,
  categorizedAiCount: money, categorizedManualCount: money
});
const breakdownItem = z.object({ label, amountEur: amount, group: label.optional() });
const workspace = z.object({
  status: z.enum(["ready", "disconnected"]),
  source: z.literal("digitpro").optional(),
  updatedAt: timestamp.optional(),
  year: year.optional(),
  month: month.optional(),
  coverage: label.optional(),
  recap: recap.optional(),
  timeline: z.array(z.object({
    month, revenueEur: money, expensesEur: money, cashEur: money, remunerationEur: money,
    incomeTaxEur: money, estimatedTaxEur: money
  })).max(12).optional(),
  expenseBreakdown: z.array(breakdownItem).max(100).optional(),
  reserveBreakdown: z.array(breakdownItem).max(30).optional(),
  tasks: z.array(z.object({ id: label, title: label, detail: label.nullish(), state: label.nullish(), dueDate: day.nullish() })).max(250).optional(),
  invoices: z.array(entry).max(500).optional(),
  transactions: z.array(entry).max(2500).optional(),
  modules: z.partialRecord(z.enum(hiwayModuleKeys), moduleSchema).optional()
});
export type HiwayWorkspacePayload = z.output<typeof workspace>;

export function parseHiwayWorkspacePayload(data: unknown): HiwayWorkspacePayload | null {
  const result = workspace.safeParse(data);
  if (!result.success || (result.data.status === "ready" && result.data.source !== "digitpro")) return null;
  const months = result.data.timeline?.map((row) => row.month) ?? [];
  if (new Set(months).size !== months.length ||
      (result.data.year != null && months.some((key) => !key.startsWith(String(result.data.year) + "-")))) return null;
  return result.data;
}

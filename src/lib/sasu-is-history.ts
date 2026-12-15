import type { DashboardTx } from "./dashboard-metrics";
import { deriveExpenseBucket } from "./derived-expense-bucket";
import { IK_CATEGORY_LABEL } from "./expense-category-map";

export type HistoricalKey = "ndf" | "ik" | "ancv" | "cesu";
export type HistoricalAmount = {
  source?: "Hiway" | "Qonto";
  annual: number;
  monthly: number;
  months: number;
  years: number[];
};
export type SasuIsHistory = Partial<Record<HistoricalKey, HistoricalAmount>>;

const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

function isQontoPro(tx: DashboardTx) {
  return tx.scope !== "personal" &&
    /\bqonto\b/i.test([tx.importFormat, tx.bankName, tx.company].filter(Boolean).join(" "));
}

function budgetKind(tx: DashboardTx): HistoricalKey | null {
  const label = fold(tx.label);
  const classification = deriveExpenseBucket(tx);
  if (classification === IK_CATEGORY_LABEL || /\bindemnit\w*\s*(?:de\s*)?kilomet|\bik\b/.test(label)) return "ik";
  if (classification === "CESU") return "cesu";
  if (classification === "ANCV") return "ancv";
  // Energy, rent and other explicitly named reimbursements are not meal/travel provisions.
  if (/\b(engie|edf|electricite|energie|loyer|internet|orange|sfr|free)\b/.test(label)) return null;
  if (classification === "NDF" || /\bnotes?\s+(?:de\s+)?frais\b|\bndf\b/.test(label)) return "ndf";
  return null;
}

/** Forecast from observed pro cash movements, not from IR accounting or personal advances. */
export function estimateSasuIsHistory(transactions: readonly DashboardTx[], today: string): SasuIsHistory {
  const closedMonth = today.slice(0, 7);
  const coverage = new Map<string, Set<string>>();
  const eligible: DashboardTx[] = [];
  for (const tx of transactions) {
    const date = tx.date.slice(0, 10);
    const month = date.slice(0, 7);
    if (!/^202[56]-(?:0[1-9]|1[0-2])-\d{2}$/.test(date) || month >= closedMonth || !isQontoPro(tx)) continue;
    if (!Number.isFinite(tx.amount) || tx.amount === 0 || /^\[en cours\]/i.test(tx.label)) continue;
    const days = coverage.get(month) ?? new Set<string>();
    days.add(date);
    coverage.set(month, days);
    if (tx.amount < 0) eligible.push(tx);
  }

  // Require real activity in a month and at least half a year of observed months.
  // Never extrapolate during the still-open month; gaps aren't treated as zero expenses.
  const monthsByYear = new Map<number, string[]>();
  for (const [month, dates] of coverage) {
    if (dates.size < 3) continue;
    const year = Number(month.slice(0, 4));
    const months = monthsByYear.get(year) ?? [];
    months.push(month);
    monthsByYear.set(year, months);
  }
  const recurringMonths = new Set([...monthsByYear.values()].filter(months => months.length >= 6).flat());
  const fullYearMonths = new Set([...monthsByYear.values()].filter(months => months.length === 12).flat());
  const seen = new Set<string>();
  const totals: Record<HistoricalKey, number> = { ndf: 0, ik: 0, ancv: 0, cesu: 0 };
  for (const tx of eligible) {
    const kind = budgetKind(tx);
    if (!kind) continue;
    const months = kind === "ndf" || kind === "ik" ? recurringMonths : fullYearMonths;
    if (!months.has(tx.date.slice(0, 7))) continue;
    const amount = Math.round(Math.abs(tx.amount) * 100);
    const reference = fold(tx.label.split(" · ")[0] ?? tx.label);
    const key = [tx.date.slice(0, 10), kind, amount, reference].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    totals[kind] += amount;
  }

  const result: SasuIsHistory = {};
  for (const kind of ["ndf", "ik", "ancv", "cesu"] as const) {
    const months = kind === "ndf" || kind === "ik" ? recurringMonths : fullYearMonths;
    if (!months.size || totals[kind] <= 0) continue;
    const monthlyCents = totals[kind] / months.size;
    result[kind] = {
      annual: Math.round(monthlyCents * 12) / 100, monthly: Math.round(monthlyCents) / 100,
      months: months.size, years: [...new Set([...months].map(month => Number(month.slice(0, 4))))].sort()
    };
  }
  return result;
}


/** Branch-private snapshot: only the verified account can receive the historical aggregate. */
export function readHiwayIkForecast(raw: string | undefined, authenticatedEmail: string | undefined, privateMode: boolean): HistoricalAmount | undefined {
  if (!raw || !authenticatedEmail || !privateMode) return;
  try {
    const { owner, periods } = JSON.parse(raw);
    if (typeof owner !== "string" || owner.trim().toLowerCase() !== authenticatedEmail.trim().toLowerCase()
      || !Array.isArray(periods) || !periods.length || periods.length > 2) return;
    const years: number[] = [];
    let cents = 0;
    let months = 0;
    for (const period of periods) {
      if (!period || ![2025, 2026].includes(period.year) || years.includes(period.year)
        || !Number.isInteger(period.months) || period.months < 6 || period.months > 12
        || !Number.isSafeInteger(period.cents) || period.cents <= 0 || period.cents > 100_000_000) return;
      years.push(period.year);
      months += period.months;
      cents += period.cents;
    }
    return { source: "Hiway", annual: Math.round(cents * 12 / months) / 100, monthly: Math.round(cents / months) / 100, months, years: years.sort() };
  } catch {
    return;
  }
}

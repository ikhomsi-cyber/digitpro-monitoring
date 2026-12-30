import { buildCsgHistory } from "./csg-history";
import { computeDashboardHeroStats } from "./dashboard-hero-stats";
import { withOutstandingInvoiceCsg } from "./dashboard-invoice-stats";
import { outstandingHiwayInvoices } from "./hiway-invoice-aggregate";
import type { DashboardTx } from "./dashboard-metrics";
import { hiwayInvoiceReference, type HiwayInvoice } from "./gmail/hiway-invoice-parser";

const money = (value: number) => Math.round(value * 100) / 100;
export const RESIDENCE_RECOURSE_YEARS = [2023, 2024, 2025] as const;

export type ResidenceFunding = {
  cashEur: number;
  csgReserveEur: number;
  vatReserveEur: number;
  outstandingHtEur: number;
  outstandingVatEur: number;
  outstandingTtcEur: number;
  outstandingCount: number;
  outstandingInvoices?: {reference: string | null; date: string; amountHt: number}[];
  transferableNowEur: number;
  transferableAfterInvoicesEur: number;
  extraAfterInvoicesEur: number;
  /** Null if the history for any contested year is missing. */
  potentialReleaseEur: number | null;
  extraAfterRecourseEur: number | null;
  transferableWithRecourseEur: number | null;
  recourseYears: {year: number; csg97Eur: number; csg172Eur: number; differenceEur: number}[];
  asOf: string;
};

/** Cash-flow simulation, not distributable profit or a bank balance.
 * The dashboard reserve already includes CSG on outstanding invoices.
 * Only their unpaid HT is added to the projected transferable amount:
 * the corresponding VAT is reserved at collection, never before. */
export function calculateResidenceFunding({
  cashEur, csgReserveEur, vatReserveEur, outstandingHtEur, outstandingCount, recourseYears, asOf,
}: Pick<ResidenceFunding, "cashEur" | "csgReserveEur" | "vatReserveEur" | "outstandingHtEur" | "outstandingCount" | "recourseYears" | "asOf">): ResidenceFunding {
  const debt = money(csgReserveEur + vatReserveEur);
  const transferableNowEur = money(Math.max(0, cashEur - debt));
  const transferableAfterInvoicesEur = money(Math.max(0, cashEur + outstandingHtEur - debt));
  const selected = recourseYears.filter(row => RESIDENCE_RECOURSE_YEARS.some(year => year === row.year));
  const complete = RESIDENCE_RECOURSE_YEARS.every(year => selected.some(row => row.year === year));
  const potentialReleaseEur = complete
    ? money(Math.min(csgReserveEur, Math.max(0, selected.reduce((sum, row) => sum + row.differenceEur, 0))))
    : null;
  const transferableWithRecourseEur = potentialReleaseEur === null ? null
    : money(Math.max(0, cashEur + outstandingHtEur - debt + potentialReleaseEur));
  return {
    cashEur, csgReserveEur, vatReserveEur, outstandingHtEur, outstandingCount,
    outstandingVatEur: money(outstandingHtEur * 0.2),
    outstandingTtcEur: money(outstandingHtEur * 1.2),
    transferableNowEur, transferableAfterInvoicesEur,
    extraAfterInvoicesEur: money(transferableAfterInvoicesEur - transferableNowEur),
    potentialReleaseEur, transferableWithRecourseEur,
    extraAfterRecourseEur: transferableWithRecourseEur === null ? null : money(transferableWithRecourseEur - transferableAfterInvoicesEur),
    recourseYears: selected, asOf
  };
}

export function buildResidenceFunding(transactions: DashboardTx[], invoices: HiwayInvoice[] | null, cash: number | null, asOf: string): ResidenceFunding | null {
  const rows = transactions.filter(tx => (tx.scope ?? "pro") === "pro" && tx.date.slice(0,10) <= asOf);
  const now = new Date(`${asOf}T12:00:00Z`);
  if (!rows.length || !invoices || rows.some(row => !Number.isFinite(row.amount))) return null;
  const issued = invoices.filter(invoice => !!invoice.date && invoice.date <= asOf);
  if (issued.some(invoice => invoice.amountKind === "inconnu" || invoice.amountEur === null || !Number.isFinite(invoice.amountEur))) return null;
  const base = computeDashboardHeroStats(rows, now, {qontoLiveBalanceEur:cash});
  const stats = withOutstandingInvoiceCsg(base, issued, rows, now);
  if (stats.soldeQontoEur === null || !Number.isFinite(stats.soldeQontoEur)) return null;
  // Identical scope to the dashboard's 17.2% provision: the prescribed 2022
  // invoice history must not consume later receipts or create phantom receivables.
  const outstanding = outstandingHiwayInvoices(
    issued.filter(invoice => invoice.date >= "2023-01-01"),
    rows.filter(transaction => transaction.date.slice(0,10) >= "2023-01-01"),
    now
  );
  const outstandingHtEur = money(outstanding.reduce((sum, invoice) => sum + invoice.amountHt, 0));
  const recourseYears = buildCsgHistory(rows, now)
    .filter(row => RESIDENCE_RECOURSE_YEARS.some(year => row.year === year) && rows.some(tx => tx.date.startsWith(String(row.year))))
    .map(({year, csg97Eur, csg172Eur, differenceEur}) => ({year, csg97Eur, csg172Eur, differenceEur}));
  const funding = calculateResidenceFunding({
    cashEur: stats.soldeQontoEur,
    csgReserveEur: stats.csgComparaison172Eur,
    vatReserveEur: stats.detteTvaDepuisDebutEur,
    outstandingHtEur,
    outstandingCount: outstanding.length,
    recourseYears,
    asOf
  });
  return {...funding, outstandingInvoices: outstanding.map(invoice => ({
    reference: invoice.subject ? hiwayInvoiceReference(invoice.subject) : null,
    date: invoice.date,
    amountHt: money(invoice.amountHt)
  }))};
}

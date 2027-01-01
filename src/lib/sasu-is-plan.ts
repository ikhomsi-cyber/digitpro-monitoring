import { isRevenueCategory } from "./revenue-category";
import { isPowensComingStoredLabel } from "./ndf-digitpro";
import { workdayDate, workdayFraction, sumWorkdayFractions, isWorkdayKey } from "./workday-fraction";
import { resolveBillableTjmForMonth, type BillableRatePeriod } from "./billable-client-days";
import { annualMileageAllowanceEur, commuteRoundTripKm } from "./pluxee-commute-indemnity";

import { getFrenchPublicHolidaysForYear } from "./fr-public-holidays";

export const SASU_IS_YEAR = 2027;
export const sasuIsMoneyKeys = ["hiway", "bulletin", "brut", "patronales", "ancv", "cesu", "loyer", "autres", "ndf", "ik", "marge", "reintegrations"] as const;
export type MoneyKey = typeof sasuIsMoneyKeys[number];
export type IsSettings = Record<MoneyKey, number | null> & { reducedIs: boolean };
export const defaultIsSettings: IsSettings = {
  hiway: 125, bulletin: 25, brut: null, patronales: null, ancv: null, cesu: null,
  loyer: 313.57, autres: null, ndf: null, ik: null, marge: 0, reintegrations: null, reducedIs: false
};

export function parseIsSettings(value: unknown): IsSettings {
  if (typeof value !== "object" || value === null) return { ...defaultIsSettings };
  const raw = value as Record<string, unknown>;
  return Object.assign(
    { ...defaultIsSettings },
    Object.fromEntries(sasuIsMoneyKeys.flatMap(key => {
      const field = raw[key];
      return field === null || (typeof field === "number" && Number.isFinite(field) && field >= 0 && field <= 10_000_000)
        ? [[key, field]] : [];
    })),
    { reducedIs: raw.reducedIs === true }
  );
}

const cents = (euros: number | null) => Math.round((euros ?? 0) * 100);
const eur = (amount: number) => amount / 100;

export function isoDateParis(now: Date) {
  const values = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  return ["year", "month", "day"].map(type => values.find(p => p.type === type)?.value).join("-");
}

export function estimateCorporateTaxCents(resultCents: number, reduced: boolean) {
  const positive = Math.max(0, resultCents);
  const lower = reduced ? Math.min(positive, 4_250_000) : 0;
  return Math.round(lower * 0.15 + (positive - lower) * 0.25);
}

type Inputs = {
  dates: readonly string[];
  commuteDates: ReadonlySet<string>;
  extraKmByMonth: Record<string, number>;
  ndfRecorded: number;
  ratePeriods: readonly BillableRatePeriod[];
  fallbackTjm: number;
  today: string;
  includePlanned: boolean;
  settings: IsSettings;
};

export function computeIsPlan(input: Inputs) {
  const { settings: s, today, includePlanned } = input;
  const included = (iso: string) => iso.startsWith(`${SASU_IS_YEAR}-`) && (includePlanned || iso <= today);
  const holidays = getFrenchPublicHolidaysForYear(SASU_IS_YEAR);
  const rows = [...new Set(input.dates)].sort().filter(key => {
    const iso = workdayDate(key);
    if (!included(iso) || !isWorkdayKey(key) || holidays.has(iso)) return false;
    const date = new Date(`${iso}T12:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso
      && date.getUTCDay() > 0 && date.getUTCDay() < 6;
  });
  const fixedItems = [
    { label: "Hiway", amount: cents(s.hiway) * 12 },
    { label: "Bulletins de paie", amount: cents(s.bulletin) * 12 },
    { label: "Rémunération brute du président", amount: cents(s.brut) },
    { label: "Cotisations patronales", amount: cents(s.patronales) },
    { label: "ANCV", amount: cents(s.ancv) },
    { label: "CESU", amount: cents(s.cesu) },
    { label: "Loyer versé au dirigeant", amount: cents(s.loyer) * 12 },
    { label: "Autres charges fixes", amount: cents(s.autres) }
  ];
  const fixed = fixedItems.reduce((sum, item) => sum + item.amount, 0);
  const km = [...input.commuteDates].filter(included).length * commuteRoundTripKm()
    + Object.entries(input.extraKmByMonth).filter(([month]) => included(`${month}-01`))
      .reduce((sum, [, value]) => sum + (Number.isFinite(value) && value > 0 ? value : 0), 0);
  const observedIk = cents(annualMileageAllowanceEur(km));
  const observedNdf = cents(input.ndfRecorded);
  // Annual targets include recorded expenses; never add a reimbursement a second time.
  const ndf = Math.max(observedNdf, cents(s.ndf));
  const ik = Math.max(observedIk, cents(s.ik));
  const operatingTarget = fixed + ndf + ik;
  const simulate = (revenue: number) => {
    const fixedCovered = Math.min(fixed, revenue);
    const expenseCovered = Math.min(ndf + ik, Math.max(0, revenue - fixed));
    const surplus = revenue - operatingTarget;
    const taxable = Math.max(0, surplus + cents(s.reintegrations));
    const tax = estimateCorporateTaxCents(taxable, s.reducedIs);
    return { taxable: eur(taxable), fixedCovered: eur(fixedCovered), expenseCovered: eur(expenseCovered),
      surplus: eur(surplus), tax: eur(tax), afterIs: eur(surplus - tax) };
  };

  let revenue = 0;
  let coverageDate: string | null = null;
  let fixedCoverageDate: string | null = null;
  const days = rows.map(key => {
    const date = workdayDate(key);
    const fraction = workdayFraction(key);
    const rate = Math.round(fraction * cents(resolveBillableTjmForMonth(input.ratePeriods, date.slice(0, 7), input.fallbackTjm)));
    revenue += rate;
    if (revenue >= fixed && fixed > 0 && fixedCoverageDate === null) fixedCoverageDate = date;
    if (revenue >= operatingTarget && operatingTarget > 0 && coverageDate === null) coverageDate = date;
    return { date, fraction, planned: date > today, rate: eur(rate), revenue: eur(revenue), ...simulate(revenue) };
  });
  const result = simulate(revenue);
  const remaining = Math.max(0, operatingTarget - revenue);
  const nextRate = resolveBillableTjmForMonth(input.ratePeriods,
    today.startsWith(`${SASU_IS_YEAR}-`) ? today.slice(0, 7) : `${SASU_IS_YEAR}-01`, input.fallbackTjm);
  return {
    days, workedDays: sumWorkdayFractions(rows), revenue: eur(revenue), fixed: eur(fixed), expenses: eur(ndf + ik), ...result,
    fixedItems: fixedItems.map(item => ({ ...item, amount: eur(item.amount) })),
    ndf: eur(ndf), ik: eur(ik), observedNdf: eur(observedNdf), observedIk: eur(observedIk),
    fixedCoverageDate, coverageDate, remaining: eur(remaining),
    extraDays: cents(nextRate) > 0 ? Math.ceil(remaining / cents(nextRate)) : null, nextRate,
    incomplete: sasuIsMoneyKeys.filter(key => s[key] === null),
    netIllustrative: eur(Math.round(Math.max(0, cents(result.afterIs)) * 0.686))
  };
}

export const fixedBreakdownLabels = {
  hiwayExtra: "Complément Hiway / comptabilité", bank: "Qonto", telecom: "Téléphone et internet",
  cfe: "CFE (historique)", software: "Logiciels et formalités"
} as const;
export type FixedBreakdown = Partial<Record<keyof typeof fixedBreakdownLabels, number>>;
export function parseBudgetImport(raw: unknown): { settings: Partial<IsSettings>; fixedBreakdown: FixedBreakdown } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { settings, fixedBreakdown } = raw as { settings?: Record<string, unknown>; fixedBreakdown?: Record<string, unknown> };
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return null;
  const valid = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 10_000_000;
  const values = sasuIsMoneyKeys.flatMap(key => valid(settings[key]) ? [[key, settings[key]]] : []);
  if (!values.length) return null;
  return { settings: Object.fromEntries(values), fixedBreakdown: Object.fromEntries(
    Object.keys(fixedBreakdownLabels).flatMap(key => valid(fixedBreakdown?.[key]) ? [[key, fixedBreakdown?.[key]]] : [])) };
}
export const isBudgetGroups = ["essentiels", "frais", "avantages", "marge"] as const;
export type IsBudgetGroup = typeof isBudgetGroups[number];
export type IsBudgetTracking = Partial<Record<IsBudgetGroup, { spent: number; closed: boolean }>>;

export function parseBudgetTracking(raw: unknown): IsBudgetTracking {
  if (typeof raw !== "object" || raw === null) return {};
  const data = raw as IsBudgetTracking;
  return Object.fromEntries(isBudgetGroups.flatMap(key => {
    const row = data[key];
    return row && typeof row.spent === "number" && Number.isFinite(row.spent) && row.spent >= 0 && row.spent <= 10_000_000
      ? [[key, { spent: row.spent, closed: row.closed === true }]] : [];
  }));
}

/** Réserve de pilotage, distincte du résultat fiscal : les dépenses consommées ne sont pas un reliquat. */
export function allocateIsBudget(revenue: number, targets: Record<IsBudgetGroup, number>, tracking: IsBudgetTracking) {
  let available = Math.max(0, cents(revenue));
  const payments = isBudgetGroups.map(key => {
    const paid = Math.min(available, cents(tracking[key]?.spent ?? 0));
    available -= paid;
    return paid;
  });
  let cumulative = 0;
  const groups = isBudgetGroups.map((key, index) => {
    const planned = Math.max(0, cents(targets[key]));
    const spent = cents(tracking[key]?.spent ?? 0);
    const closed = tracking[key]?.closed === true;
    const target = closed ? spent : Math.max(spent, planned);
    cumulative += target;
    const reserved = Math.min(available, target - spent);
    available -= reserved;
    const funded = payments[index] + reserved;
    return { key, planned: eur(planned), target: eur(target), funded: eur(funded), spent: eur(spent), closed,
      balance: eur(Math.max(0, funded - spent)), toFund: eur(target - funded), cumulative: eur(cumulative),
      overrun: eur(Math.max(0, spent - planned)) };
  });
  return { groups, target: eur(cumulative), remaining: eur(groups.reduce((sum, group) => sum + cents(group.toFund), 0)), unallocated: eur(available) };
}

// Les réserves suivent la date bancaire, sans décalage analytique en fin de mois.
export function isReceiptsHt(rows: readonly import("./dashboard-metrics").DashboardTx[], today: string) {
  let total = 0;
  for (const tx of rows) {
    const date = tx.date.slice(0, 10);
    if (!date.startsWith("2027-") || date > today || (tx.scope ?? "pro") !== "pro"
      || !isRevenueCategory(tx.category) || isPowensComingStoredLabel(tx.label)
      || !Number.isFinite(tx.amount)) continue;
    total += cents(tx.amount);
  }
  return eur(Math.max(0, Math.round(total / 1.2)));
}

export function reserveForecast(received: number, targets: Record<IsBudgetGroup, number>, tracking: IsBudgetTracking, tax: number) {
  // Les dépenses déjà réglées ont consommé la trésorerie, quelle que soit leur priorité.
  const paid = isBudgetGroups.reduce((sum, key) => sum + cents(tracking[key]?.spent ?? 0), 0);
  const receipts = Math.max(0, cents(received));
  const cash = Math.max(0, receipts - paid);
  const provision = Math.min(cash, cents(tax));
  const budget = allocateIsBudget(eur(receipts - provision), targets, tracking);
  const taxGap = cents(tax) - provision;
  return { ...budget, provision: eur(provision), taxGap: eur(taxGap),
    remaining: eur(cents(budget.remaining) + taxGap),
    priority: budget.groups.find(group => group.toFund > 0) };
}

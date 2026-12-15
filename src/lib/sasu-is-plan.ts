import { resolveBillableTjmForMonth, type BillableRatePeriod } from "./billable-client-days";
import { annualMileageAllowanceEur, commuteRoundTripKm } from "./pluxee-commute-indemnity";

import { getFrenchPublicHolidaysForYear } from "./fr-public-holidays";

export const SASU_IS_YEAR = 2027;
export const sasuIsMoneyKeys = ["hiway", "bulletin", "brut", "patronales", "ancv", "cesu", "loyer", "autres", "ndf", "ik", "reintegrations"] as const;
export type MoneyKey = typeof sasuIsMoneyKeys[number];
export type IsSettings = Record<MoneyKey, number | null> & { reducedIs: boolean };
export const defaultIsSettings: IsSettings = {
  hiway: 125, bulletin: 25, brut: null, patronales: null, ancv: null, cesu: null,
  loyer: 290, autres: null, ndf: null, ik: null, reintegrations: null, reducedIs: false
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
  const rows = [...new Set(input.dates)].sort().filter(iso => {
    if (!included(iso) || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || holidays.has(iso)) return false;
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
    return { fixedCovered: eur(fixedCovered), expenseCovered: eur(expenseCovered),
      surplus: eur(surplus), tax: eur(tax), afterIs: eur(surplus - tax) };
  };

  let revenue = 0;
  let coverageDate: string | null = null;
  let fixedCoverageDate: string | null = null;
  const days = rows.map(date => {
    const rate = cents(resolveBillableTjmForMonth(input.ratePeriods, date.slice(0, 7), input.fallbackTjm));
    revenue += rate;
    if (revenue >= fixed && fixed > 0 && fixedCoverageDate === null) fixedCoverageDate = date;
    if (revenue >= operatingTarget && operatingTarget > 0 && coverageDate === null) coverageDate = date;
    return { date, planned: date > today, rate: eur(rate), revenue: eur(revenue), ...simulate(revenue) };
  });
  const result = simulate(revenue);
  const remaining = Math.max(0, operatingTarget - revenue);
  const nextRate = resolveBillableTjmForMonth(input.ratePeriods,
    today.startsWith(`${SASU_IS_YEAR}-`) ? today.slice(0, 7) : `${SASU_IS_YEAR}-01`, input.fallbackTjm);
  return {
    days, revenue: eur(revenue), fixed: eur(fixed), expenses: eur(ndf + ik), ...result,
    fixedItems: fixedItems.map(item => ({ ...item, amount: eur(item.amount) })),
    ndf: eur(ndf), ik: eur(ik), observedNdf: eur(observedNdf), observedIk: eur(observedIk),
    fixedCoverageDate, coverageDate, remaining: eur(remaining),
    extraDays: cents(nextRate) > 0 ? Math.ceil(remaining / cents(nextRate)) : null, nextRate,
    incomplete: sasuIsMoneyKeys.filter(key => s[key] === null),
    netIllustrative: eur(Math.round(Math.max(0, cents(result.afterIs)) * 0.686))
  };
}

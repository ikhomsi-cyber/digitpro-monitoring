import type { buildMobileActivity, buildMobileActivityMonth } from './activity';
import type { buildMobileOverview } from './overview';

// Installed v1 Swift builds decode these quantities as Int. Keep that contract
// until the native client is updated; expose exact fractional values alongside it.
function wholeDay(n: number) { return Math.floor(n); }
export function legacyActivityMonth<T extends ReturnType<typeof buildMobileActivityMonth>>(value: T) {
  const { kpis, gauge } = value;
  return { ...value,
    kpis: { ...kpis, jours: wholeDay(kpis.jours), joursEquivalent: kpis.jours },
    gauge: { ...gauge, countedBillable: wholeDay(gauge.countedBillable),
      totalBillableMonth: wholeDay(gauge.totalBillableMonth),
      remainingBillable: wholeDay(gauge.totalBillableMonth) - wholeDay(gauge.countedBillable),
      dayEquivalents: { counted: gauge.countedBillable, total: gauge.totalBillableMonth, remaining: gauge.remainingBillable } }
  };
}
export function legacyActivity(value: ReturnType<typeof buildMobileActivity>) {
  const month = legacyActivityMonth(value);
  const snapshot = (row: typeof value.performance.bestMonth) => ({ ...row, workedDays: wholeDay(row.workedDays), workedDayEquivalents: row.workedDays });
  return { ...month,
    productivity: { ...value.productivity, workedDays: wholeDay(value.productivity.workedDays), workedDayEquivalents: value.productivity.workedDays },
    performance: { ...value.performance, bestMonth: snapshot(value.performance.bestMonth), worstMonth: snapshot(value.performance.worstMonth) },
    pace: { ...value.pace, workedDaysYtd: wholeDay(value.pace.workedDaysYtd), workedDayEquivalentsYtd: value.pace.workedDaysYtd }
  };
}
export function legacyOverview(value: ReturnType<typeof buildMobileOverview>) {
  return { ...value,
    activityMonths: value.activityMonths.map(row => ({ ...row, workedDays: wholeDay(row.workedDays), workedDayEquivalents: row.workedDays })),
    widget: { ...value.widget, workedDays: wholeDay(value.widget.workedDays), totalWorkdays: wholeDay(value.widget.totalWorkdays),
      workedDayEquivalents: value.widget.workedDays, totalWorkdayEquivalents: value.widget.totalWorkdays }
  };
}

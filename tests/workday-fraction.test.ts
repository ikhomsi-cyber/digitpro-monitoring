import { describe, expect, it } from 'vitest';
import { cycleWorkdayFraction, workdayKey, setWorkdayFraction, selectedWorkdayFraction, sumWorkdayFractions } from '@/lib/workday-fraction';
import { computeAgendaBillableGauge, computeMonthActivityCaHt, countSelectedDaysInMonth } from '@/lib/billable-calendar-metrics';
import { computeActivityYearRevenueHt, countWorkedDaysInYear } from '@/lib/activity-productivity';
import { computeIsPlan, defaultIsSettings } from '@/lib/sasu-is-plan';
import { buildMobileActivityMonth } from '@/lib/mobile/activity';
import { buildBriefActivity } from '@/lib/daily-brief-activity';

describe('Demi-journées Activité', () => {
  const now = new Date(2027, 0, 5, 12);
  const dates = ['2027-01-04', workdayKey('2027-01-05', 0.5), workdayKey('2027-01-06', 0.5)];
  const selected = new Set(dates);
  it('switches between 0, 0.5 and 1 without duplicating dates', () => {
    const days = new Set(['2027-01-04']);
    setWorkdayFraction(days, '2027-01-04', 0.5);
    expect(selectedWorkdayFraction(days, '2027-01-04')).toBe(0.5);
    expect(sumWorkdayFractions(days)).toBe(0.5);
    setWorkdayFraction(days, '2027-01-04', 1);
    expect([...days]).toEqual(['2027-01-04']);
    setWorkdayFraction(days, '2027-01-04', 0);
    expect(days.size).toBe(0);
  });
  it('cycles empty → full → half → empty over repeated taps without changing other dates', () => {
    const date = '2027-01-05';
    const original = new Set(['2027-01-04']);
    const first = cycleWorkdayFraction(original, date);
    expect(selectedWorkdayFraction(first, date)).toBe(1);
    expect(sumWorkdayFractions(first)).toBe(2);
    const second = cycleWorkdayFraction(first, date);
    expect(selectedWorkdayFraction(second, date)).toBe(0.5);
    expect(sumWorkdayFractions(second)).toBe(1.5);
    const third = cycleWorkdayFraction(second, date);
    expect(third).toEqual(original);
    expect(first.has(date)).toBe(true);
    expect(original.has(date)).toBe(false);
    expect(cycleWorkdayFraction(third, date)).toEqual(first);
  });
  it('counts half of today, excludes future work, and uses the correct revenue', () => {
    expect(computeAgendaBillableGauge(selected, 2027, 0, now)).toMatchObject({ countedBillable: 1.5, totalBillableMonth: 2, remainingBillable: 0.5 });
    expect(computeMonthActivityCaHt(selected, [], 940, '2027-01', now)).toMatchObject({ caHtEur: 1410, billableDays: 1.5 });
    expect(countSelectedDaysInMonth(selected, 2027, 0)).toBe(2);
    expect(countWorkedDaysInYear(selected, 2027)).toBe(2);
    expect(computeActivityYearRevenueHt(selected, 2027, [], 940)).toBe(1880);
  });
  it('keeps mileage independent of work duration and fills IS reserves proportionally', () => {
    const plan = computeIsPlan({ dates, commuteDates: new Set(['2027-01-05']), extraKmByMonth: {}, ndfRecorded: 0, ratePeriods: [], fallbackTjm: 940, today: '2027-01-05', includePlanned: false, settings: defaultIsSettings });
    expect(plan.workedDays).toBe(1.5);
    expect(plan.revenue).toBe(1410);
    expect(plan.days[1]).toMatchObject({ date: '2027-01-05', rate: 470, fraction: 0.5 });
    expect(plan.observedIk).toBeGreaterThan(0);
  });
  it('returns civil dates, fractional KPIs and boolean compatibility in mobile data', () => {
    const result = buildMobileActivityMonth({workDays: dates, vacationDays: [], commuteDays: ['2027-01-05'], mileageExtraKmByMonth: {}, tjm: 940, rates: []}, '2027-01', now);
    expect(result.days.find(day => day.iso === '2027-01-05')).toMatchObject({ worked: true, workFraction: 0.5, commute: true });
    expect(result.kpis.caEstime).toBe(1410);
  });
  it('includes half a day on the rate period end date in the daily report', () => {
    const result = buildBriefActivity({date:'2027-01-05', transactions: [], invoices: [], cash:null, settings:{days:dates, tjm:940, rates:[{clientName:'Test',startDate:'2027-01-01',endDate:'2027-01-05',tjmHt:940}]}});
    expect(result.workedMonth).toBe(1.5);
    expect(result.plannedMonth).toBe(0.5);
    expect(result.generatedRevenueHt).toBe(1410);
  });
});

it('preserves the installed native client integer schema while exposing exact values', async () => {
  const { legacyActivityMonth } = await import('@/lib/mobile/legacy-workday-format');
  const result = legacyActivityMonth(buildMobileActivityMonth({workDays:['2027-01-04','2027-01-05:half'], vacationDays:[], commuteDays:[], mileageExtraKmByMonth:{}, tjm:940, rates:[]}, '2027-01', new Date(2027,0,5,12)));
  expect(result.kpis).toMatchObject({jours:1,joursEquivalent:1.5,caEstime:1410});
  expect(result.gauge.dayEquivalents.counted).toBe(1.5);
});

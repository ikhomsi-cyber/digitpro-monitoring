/** Internal calendar selection keys: legacy ISO dates are full days; `:half` is half a day.
 * Always convert back to a civil date before comparing dates or persisting to SQL.
 */
export const HALF_WORKDAY_SUFFIX = ':half';
export const workdayDate = (key: string) => key.slice(0, 10);
export const workdayFraction = (key: string): 0.5 | 1 => key.endsWith(HALF_WORKDAY_SUFFIX) ? 0.5 : 1;
export const workdayKey = (date: string, fraction: number) => workdayDate(date) + (fraction === 0.5 ? HALF_WORKDAY_SUFFIX : '');
export const isWorkdayKey = (key: string) => /^\d{4}-\d{2}-\d{2}(?::half)?$/.test(key);
export function selectedWorkdayFraction(selected: ReadonlySet<string>, date: string): 0 | 0.5 | 1 {
  return selected.has(date) ? 1 : selected.has(workdayKey(date, 0.5)) ? 0.5 : 0;
}
export function setWorkdayFraction(selected: Set<string>, date: string, fraction: 0 | 0.5 | 1) {
  selected.delete(date);
  selected.delete(workdayKey(date, 0.5));
  if (fraction) selected.add(workdayKey(date, fraction));
  return selected;
}
/** One activation per date: empty → full → half → empty. */
export function cycleWorkdayFraction(selected: ReadonlySet<string>, date: string): Set<string> {
  const current = selectedWorkdayFraction(selected, date);
  return setWorkdayFraction(new Set(selected), date, current === 0 ? 1 : current === 1 ? 0.5 : 0);
}
export function sumWorkdayFractions(keys: Iterable<string>): number {
  return Array.from(keys).reduce((sum, key) => sum + workdayFraction(key), 0);
}

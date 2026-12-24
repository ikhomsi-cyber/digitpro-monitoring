import { workdayKey } from "@/lib/workday-fraction";
import "server-only";

import { computeDashboardHeroStats, type DashboardHeroStats } from "@/lib/dashboard-hero-stats";
import { loadQontoLiveBalanceEur } from "@/lib/qonto/live-balance";
import { BILLABLE_CLIENT_TJM_HT, type BillableRatePeriod } from "@/lib/billable-client-days";
import { loadAllUserTransactionsFromSupabase } from "@/lib/supabase/fetch-all-transactions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseServerClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

export async function loadDashboardHeroStatsFromSupabase(
  client: SupabaseServerClient,
  now = new Date()
): Promise<{ stats: DashboardHeroStats | null; errorMessage: string | null }> {
  const { data: { user } } = await client.auth.getUser();
  const [{ transactions, errorMessage }, qontoLiveBalanceEur] = await Promise.all([
    loadAllUserTransactionsFromSupabase(client),
    loadQontoLiveBalanceEur(user?.id)
  ]);
  if (errorMessage) return { stats: null, errorMessage };
  return {
    stats: computeDashboardHeroStats(transactions, now, { qontoLiveBalanceEur }),
    errorMessage: null
  };
}

export async function loadTransactionYearBounds(
  client: SupabaseServerClient
): Promise<{ minYear: number; maxYear: number; minDateIso: string; maxDateIso: string } | null> {
  const [oldest, newest] = await Promise.all([
    client.from("transactions").select("date").order("date", { ascending: true }).limit(1).maybeSingle(),
    client.from("transactions").select("date").order("date", { ascending: false }).limit(1).maybeSingle()
  ]);
  const d0 = oldest.data?.date;
  const d1 = newest.data?.date;
  if (oldest.error || newest.error || d0 == null || d1 == null) return null;
  const minDateIso = String(d0).slice(0, 10);
  const maxDateIso = String(d1).slice(0, 10);
  const minYear = Number(minDateIso.slice(0, 4));
  const maxYear = Number(maxDateIso.slice(0, 4));
  if (!Number.isFinite(minYear) || !Number.isFinite(maxYear) || minYear > maxYear) return null;
  return { minYear, maxYear, minDateIso, maxDateIso };
}

export async function loadBillableActivitySettings(client: SupabaseServerClient, userId: string): Promise<{
  initialBillableWorkDays: string[];
  initialBillableVacationDays: string[];
  initialBillableCommuteDays: string[];
  initialMileageExtraKmByMonth: Record<string, number>;
  initialBillableTjmHt: number | null;
  initialAnnualRevenueTargetHt: number | null;
  billableRatePeriods: BillableRatePeriod[];
}> {
  const loadWorkDays = async () => {
    const days: string[] = [];
    for (let offset = 0; ; offset += 500) {
      const page = await client.from("billable_work_days").select("work_date,day_fraction")
        .eq("user_id", userId).order("work_date", { ascending: true }).range(offset, offset + 499);
      if (page.error) throw new Error("Calendrier indisponible : enregistrement suspendu.");
      days.push(...(page.data ?? []).map(row => workdayKey(row.work_date, row.day_fraction)));
      if ((page.data?.length ?? 0) < 500) return days;
    }
  };
  const [initialBillableWorkDays, vacationRes, commuteRes, mileageRes, setRes, ratesRes] = await Promise.all([
    loadWorkDays(),
    client
      .from("billable_vacation_days")
      .select("vacation_date")
      .eq("user_id", userId)
      .order("vacation_date", { ascending: true }),
    client.from("billable_commute_days").select("commute_date").eq("user_id", userId),
    client.from("billable_mileage_adjustments").select("month_date,extra_km").eq("user_id", userId),
    client
      .from("user_billable_settings")
      .select("tjm_ht,annual_revenue_target_ht")
      .eq("user_id", userId)
      .maybeSingle(),
    client
      .from("billable_rate_periods")
      .select("client_name,start_date,end_date,tjm_ht")
      .eq("user_id", userId)
      .order("start_date", { ascending: false })
  ]);

  const initialBillableVacationDays =
    !vacationRes.error && vacationRes.data
      ? vacationRes.data.map((r) =>
          String((r as { vacation_date: string }).vacation_date).slice(0, 10)
        )
      : [];
  const initialBillableCommuteDays = !commuteRes.error && commuteRes.data
    ? commuteRes.data.map((r) => String((r as { commute_date: string }).commute_date).slice(0, 10))
    : [];
  const initialMileageExtraKmByMonth: Record<string, number> = {};
  if (!mileageRes.error) for (const r of mileageRes.data ?? []) {
    const month = String((r as { month_date: string }).month_date).slice(0, 7);
    const km = Number((r as { extra_km: number | string }).extra_km);
    if (/^\d{4}-\d{2}$/.test(month) && Number.isFinite(km) && km > 0) initialMileageExtraKmByMonth[month] = km;
  }

  let initialBillableTjmHt: number | null = null;
  let initialAnnualRevenueTargetHt: number | null = null;
  if (!setRes.error && setRes.data != null) {
    const row = setRes.data as {
      tjm_ht: number | string;
      annual_revenue_target_ht?: number | string | null;
    };
    const raw = row.tjm_ht;
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0 && n !== BILLABLE_CLIENT_TJM_HT) initialBillableTjmHt = n;
    else if (Number.isFinite(n) && n > 0) initialBillableTjmHt = n;
    const targetRaw = row.annual_revenue_target_ht;
    if (targetRaw != null) {
      const target = Number(targetRaw);
      if (Number.isFinite(target) && target > 0) initialAnnualRevenueTargetHt = target;
    }
  }

  const billableRatePeriods: BillableRatePeriod[] = !ratesRes.error && ratesRes.data
    ? ratesRes.data.map((row) => {
        const r = row as {
          client_name: string | null;
          start_date: string;
          end_date: string | null;
          tjm_ht: number | string;
        };
        return {
          clientName: String(r.client_name ?? ""),
          startDate: String(r.start_date).slice(0, 10),
          endDate: r.end_date ? String(r.end_date).slice(0, 10) : null,
          tjmHt: Number(r.tjm_ht)
        };
      })
    : [];

  return {
    initialBillableWorkDays,
    initialBillableVacationDays,
    initialBillableCommuteDays,
    initialMileageExtraKmByMonth,
    initialBillableTjmHt,
    initialAnnualRevenueTargetHt,
    billableRatePeriods
  };
}

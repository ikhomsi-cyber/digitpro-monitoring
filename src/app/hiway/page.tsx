import { isDarkModeUiEnabled } from "@/lib/dark-mode-flag";
import { cookies } from "next/headers";
import { HiwayWorkspace } from "@/components/hiway/HiwayWorkspace";
import { getHiwaySection, getHiwayYear } from "@/lib/hiway-workspace-view";
import { getSupabaseRuntimeMode } from "@/lib/supabase/config";
import { getDashboardEffectiveDataMode } from "@/lib/dashboard-demo-preference";
import { isDashboardDummyDataActive } from "@/lib/dashboard-dummy-data-preference";

export const metadata = { title: "Espace Hiway | DigitPro" };
export const dynamic = "force-dynamic";

export default async function HiwayPage({ searchParams }: {
  searchParams: Promise<{ section?: string | string[]; year?: string | string[] }>;
}) {
  const { section, year } = await searchParams;
  const single = (value: string | string[] | undefined) => typeof value === "string" ? value : value?.[0];
  const store = await cookies();
  const runtimeMode = getSupabaseRuntimeMode();
  const dataMode = getDashboardEffectiveDataMode(runtimeMode, store);
  return <HiwayWorkspace
    section={getHiwaySection(single(section))}
    year={getHiwayYear(single(year))}
    latestYear={getHiwayYear(null)}
    demoMode={process.env.VERCEL_ENV === "preview" || dataMode !== "SUPABASE"}
    showDarkModeToggle={isDarkModeUiEnabled()}
    masked={isDashboardDummyDataActive(store)}
  />;
}

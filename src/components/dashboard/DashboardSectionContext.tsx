"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type Dispatch, type SetStateAction, type ReactNode
} from "react";
import {createInvestReportLoader} from "@/lib/invest-report-loader";
import type { PiloteExpenseView } from "@/lib/pilote";
import { useRouter, useSearchParams } from "next/navigation";
import { canReuseDashboardEntry, type dashboardEntry } from "@/lib/dashboard-route";

export type DashboardSection =
  | "full"
  | "activite"
  | "valeur"
  | "sasu-is"
  | "sasu"
  | "private"
  | "impots"
  | "pilote"
  | "courses"
  | "invest"
  | "chat";

export function parseDashboardSection(search: string): DashboardSection {
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (sp.get("panel") === "valeur-reelle") return "valeur";
  const s = sp.get("section");
  if (s === "activite") return "activite";
  if (s === "sasu-is") return "sasu-is";
  if (s === "sasu") return "sasu";
  if (s === "private") return "private";
  if (s === "categorisation") return "activite";
  if (s === "courses" || s === "cours") return "courses";
  if (s === "chat") return "chat";
  if (s === "rp") return "invest";
  if (s === "invest") return "invest";
  if (s === "pilote") return "pilote";
  if (s === "impots") return "impots";
  return "full";
}

type DashboardSectionContextValue = {
  piloteExpenseViews: PiloteExpenseView[];
  setPiloteExpenseViews: Dispatch<SetStateAction<PiloteExpenseView[]>>;
  section: DashboardSection;
  investReport:ReturnType<typeof createInvestReportLoader>;
  preloadInvest:()=>void;
  searchParams: URLSearchParams;
  canNavigateWithinDashboard: (href: string) => boolean;
  navigateWithinDashboard: (href: string) => void;
};

const DashboardSectionContext = createContext<DashboardSectionContextValue | null>(null);

export function DashboardSectionProvider({
  children, demoMode = false, entry = "dashboard"
}: {
  children: ReactNode;
  demoMode?: boolean;
  entry?: ReturnType<typeof dashboardEntry>;
}) {
  const reportRef=useRef<ReturnType<typeof createInvestReportLoader>|null>(null);
  if(!reportRef.current)reportRef.current=createInvestReportLoader();
  const investReport=reportRef.current;
  const preloadInvest=useCallback(()=>{if(!demoMode)void investReport.load().catch(()=>{});},[demoMode,investReport]);
  useEffect(()=>()=>investReport.clear(),[investReport]);
  const [piloteExpenseViews,setPiloteExpenseViews]=useState<PiloteExpenseView[]>(["essential"]);
  const router = useRouter();
  // Next observes both real navigations and the native History API, including Back/Forward.
  const nextSearch = useSearchParams().toString();
  const searchParams = useMemo(() => new URLSearchParams(nextSearch), [nextSearch]);
  const section = useMemo(() => parseDashboardSection(nextSearch), [nextSearch]);
  const canNavigateWithinDashboard = useCallback((href: string) => {
    const target = new URL(href, window.location.origin);
    return target.origin === window.location.origin && canReuseDashboardEntry(entry, target);
  }, [entry]);

  const navigateWithinDashboard = useCallback((href: string) => {
    const target = new URL(href, window.location.origin);
    if (target.origin !== window.location.origin) return;
    if (!canReuseDashboardEntry(entry, target)) {
      router.push(`${target.pathname}${target.search}${target.hash}`);
      return;
    }
    const path = `${target.pathname}${target.search}${target.hash}`;
    const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (path !== currentPath) window.history.pushState(null, "", path);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [entry, router]);

  const value = useMemo(() => ({
    section, searchParams, canNavigateWithinDashboard, navigateWithinDashboard,
    piloteExpenseViews, setPiloteExpenseViews, investReport, preloadInvest
  }), [section, searchParams, canNavigateWithinDashboard, navigateWithinDashboard, piloteExpenseViews, investReport, preloadInvest]);

  return <DashboardSectionContext.Provider value={value}>{children}</DashboardSectionContext.Provider>;
}

export function useDashboardSection() {
  const ctx = useContext(DashboardSectionContext);
  if (!ctx) {
    throw new Error("useDashboardSection must be used within DashboardSectionProvider");
  }
  return ctx;
}

export function useOptionalDashboardSection() {
  return useContext(DashboardSectionContext);
}

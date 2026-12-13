"use client";
import {PersonalPageSkeleton} from "./PersonalPageSkeleton";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GroceryGiftCards } from "./GroceryGiftCards";
import { GroceriesSection } from "./GroceriesSection";
import { useDashboardSection } from "./DashboardSectionContext";

export function CoursesContent({ demoMode, ownerId }: { demoMode: boolean; ownerId?: string }) {
  return <div className="space-y-4"><GroceryGiftCards demoMode={demoMode} ownerId={ownerId} /><GroceriesSection demoMode={demoMode} /></div>;
}

/** Direct Courses entry avoids loading bank history and unrelated dashboard modules. */
export function CoursesEntry({ demoMode, ownerId }: { demoMode: boolean; ownerId?: string }) {
  const router = useRouter();
  const { section } = useDashboardSection();
  useEffect(() => {
    if (section !== "courses") router.refresh();
  }, [section, router]);
  useEffect(() => {
    document.documentElement.dataset.digitproDashboardReady = "1";
    window.dispatchEvent(new Event("digitpro:dashboard-ready"));
  }, []);
  return section === "courses"
    ? <CoursesContent demoMode={demoMode} ownerId={ownerId} />
    : <PersonalPageSkeleton kind={section==='invest'?'invest':'pilote'}/>;
}

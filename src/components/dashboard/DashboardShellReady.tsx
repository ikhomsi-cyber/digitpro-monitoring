"use client";

import { useEffect } from "react";
import { DASHBOARD_READY_DATASET, DASHBOARD_READY_EVENT } from "@/lib/dashboard-transition";

/** Reveal the authenticated shell even while its financial data is streaming. */
export function DashboardShellReady() {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      document.documentElement.dataset[DASHBOARD_READY_DATASET] = "1";
      window.dispatchEvent(new Event(DASHBOARD_READY_EVENT));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}

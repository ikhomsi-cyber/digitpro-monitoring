"use client";

import { createContext, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { usePathname } from "next/navigation";
import type { HiwayWorkspaceSnapshot } from "@/lib/hiway-workspace-data";

type SessionSnapshot = { owner: string; snapshot: HiwayWorkspaceSnapshot };
type SessionState = [SessionSnapshot | null, Dispatch<SetStateAction<SessionSnapshot | null>>];
const HiwaySessionContext = createContext<SessionState | null>(null);

export function HiwayWorkspaceSession({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const state = useState<SessionSnapshot | null>(null);
  const [, setSnapshot] = state;
  useEffect(() => {
    if (pathname === "/login" || pathname === "/logout" || pathname === "/signup") setSnapshot(null);
  }, [pathname, setSnapshot]);
  return <HiwaySessionContext.Provider value={state}>{children}</HiwaySessionContext.Provider>;
}

export function useHiwayWorkspaceSession(): SessionState {
  const state = useContext(HiwaySessionContext);
  if (!state) throw new Error("Missing Hiway workspace session");
  return state;
}

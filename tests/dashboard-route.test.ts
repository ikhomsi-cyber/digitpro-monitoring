import { describe, expect, it } from "vitest";
import { canReuseDashboardEntry, dashboardEntry } from "@/lib/dashboard-route";

const url = (href: string) => new URL(href, "https://digitpro.example");

describe("dashboard navigation", () => {
  it.each([
    ["/dashboard", "dashboard"],
    ["/dashboard?section=pilote", "dashboard"],
    ["/dashboard?section=courses", "courses"],
    ["/dashboard?section=cours", "courses"],
    ["/dashboard?section=invest", "invest"],
    ["/dashboard?section=chat", "chat"],
    ["/dashboard?section=invest&panel=valeur-reelle", "dashboard"],
    ["/dashboard?section=courses&panel=lmnp", "lmnp"],
  ] as const)("selects the correct server entry for %s", (href, entry) => {
    expect(dashboardEntry(url(href).searchParams)).toBe(entry);
  });

  it("switches between full dashboard tabs without forcing a fresh server load", () => {
    expect(canReuseDashboardEntry("dashboard", url("/dashboard?section=pilote"))).toBe(true);
    expect(canReuseDashboardEntry("dashboard", url("/dashboard?panel=valeur-reelle"))).toBe(true);
  });

  it.each(["courses", "chat", "invest", "lmnp"] as const)(
    "loads a fresh server entry when leaving or entering %s",
    (entry) => {
      expect(canReuseDashboardEntry(entry, url("/dashboard?section=pilote"))).toBe(false);
      const target = entry === "lmnp" ? "/dashboard?panel=lmnp" : `/dashboard?section=${entry}`;
      expect(canReuseDashboardEntry("dashboard", url(target))).toBe(false);
    }
  );

  it("keeps settings navigation on the router", () => {
    expect(canReuseDashboardEntry("dashboard", url("/parametres"))).toBe(false);
  });
});

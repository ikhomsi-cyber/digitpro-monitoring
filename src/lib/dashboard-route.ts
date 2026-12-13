/** The specialized server entries don't load the general dashboard's data. */
export function dashboardEntry(search: URLSearchParams) {
  const panel = search.get("panel");
  if (panel === "lmnp") return "lmnp";
  if (panel === "valeur-reelle") return "dashboard";
  switch (search.get("section")) {
    case "courses":
    case "cours": return "courses";
    case "invest": return "invest";
    case "chat": return "chat";
    default: return "dashboard";
  }
}

export function canReuseDashboardEntry(
  currentEntry: ReturnType<typeof dashboardEntry>,
  target: URL
): boolean {
  return currentEntry === "dashboard" &&
    target.pathname === "/dashboard" &&
    dashboardEntry(target.searchParams) === "dashboard";
}

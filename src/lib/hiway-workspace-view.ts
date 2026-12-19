export const HIWAY_ARCHIVE_START_YEAR = 2022;
export const HIWAY_PORTAL_URL = "https://portal.hiway.fr/";

export const HIWAY_SECTIONS = [
  "accueil", "dashboard", "transactions", "virements", "cartes", "justificatifs",
  "factures", "devis", "clients", "services", "notes-de-frais", "indemnites-kilometriques",
  "patrimoine", "documents", "pilotage"
] as const;
export type HiwaySection = typeof HIWAY_SECTIONS[number];

export function getHiwaySection(value: string | null | undefined): HiwaySection {
  return HIWAY_SECTIONS.find(section => section === value) ?? "accueil";
}

export function getHiwayYear(value: string | null | undefined, date = new Date()): number {
  const current = Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(date));
  const parsed = Number(value);
  return value && /^20\d{2}$/.test(value) && parsed >= HIWAY_ARCHIVE_START_YEAR && parsed <= current ? parsed : current;
}

export function hiwayHref(section: HiwaySection, year?: number): string {
  const search = new URLSearchParams();
  if (section !== "accueil") search.set("section", section);
  if (year) search.set("year", String(year));
  return search.size ? `/hiway?${search}` : "/hiway";
}

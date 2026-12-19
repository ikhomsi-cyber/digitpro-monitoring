import { describe, expect, it } from "vitest";
import { DEFAULT_AUTH_REDIRECT, getSafeAuthRedirect } from "@/lib/auth-redirect";
import { getHiwaySection, getHiwayYear, hiwayHref } from "@/lib/hiway-workspace-view";

describe("choix d’espace Hiway et DigitPro", () => {
  it("ouvre le choix d’espace après connexion et conserve un accès direct autorisé", () => {
    expect(DEFAULT_AUTH_REDIRECT).toBe("/espaces");
    expect(getSafeAuthRedirect("/hiway?section=factures&year=2026")).toBe("/hiway?section=factures&year=2026");
    expect(getSafeAuthRedirect("/dashboard?section=sasu-is")).toBe("/dashboard?section=sasu-is");
    expect(getSafeAuthRedirect("/login")).toBe("/espaces");
  });

  it("normalise les demandes inconnues sans rediriger en dehors de DigitPro", () => {
    expect(getHiwaySection("paiement")).toBe("accueil");
    expect(getHiwaySection("justificatifs")).toBe("justificatifs");
    const now = new Date("2026-12-19T13:00:00Z");
    expect(getHiwayYear("2024", now)).toBe(2024);
    expect(getHiwayYear("2022", now)).toBe(2022);
    expect(getHiwayYear("2044", now)).toBe(2026);
    expect(getHiwayYear(undefined, now)).toBe(2026);
    expect(hiwayHref("accueil")).toBe("/hiway");
    expect(hiwayHref("indemnites-kilometriques", 2024)).toBe("/hiway?section=indemnites-kilometriques&year=2024");
  });
});

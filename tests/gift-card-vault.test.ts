import { describe, expect, it } from "vitest";
import {
  createGiftVault, giftCardExpiryStatus, openGiftVault, parseGiftBalance, sealGiftCards,
  validGiftDate, vaultStorageKey, type GiftCard
} from "../src/lib/groceries/gift-card-vault";

const card: GiftCard = {
  id: "96827f97-f771-45a1-b429-59e421d9e953", issuer: "carrefour", label: "Carrefour",
  number: "1234123412341234", pin: "0071", balanceCents: 2950, expiry: "2027-01-30", checked: "2026-12-13"
};

describe("coffre de cartes cadeaux", () => {
  it("chiffre toute la carte, permet l’édition et n’enregistre pas la clé", async () => {
    const scope = vaultStorageKey("owner-1");
    const phrase = "phrase de passe de simulation";
    const { session, sealed } = await createGiftVault(scope, phrase);
    expect(session.key.extractable).toBe(false);
    expect((await openGiftVault(scope, phrase, sealed)).cards).toEqual([]);
    const saved = await sealGiftCards(scope, session, [card]);
    expect(Object.keys(JSON.parse(saved)).sort()).toEqual(["cipher", "iv", "salt", "v"]);
    for (const field of [card.number, card.expiry, card.label, phrase]) expect(saved).not.toContain(field);
    expect((await openGiftVault(scope, phrase, saved)).cards).toEqual([card]);
    expect(JSON.parse(await sealGiftCards(scope, session, [card])).iv).not.toBe(JSON.parse(saved).iv);
    expect((await openGiftVault(scope, phrase, await sealGiftCards(scope, session, []))).cards).toEqual([]);
  });

  it("refuse mot de passe erroné, autre compte, et modification du chiffré", async () => {
    const {session} = await createGiftVault("one", "phrase test non réelle");
    const saved = await sealGiftCards("one", session, [card]);
    await expect(openGiftVault("one", "mauvaise phrase", saved)).rejects.toThrow();
    await expect(openGiftVault("two", "phrase test non réelle", saved)).rejects.toThrow();
    const altered = JSON.parse(saved);
    altered.cipher = (altered.cipher[0] === "A" ? "B" : "A") + altered.cipher.slice(1);
    await expect(openGiftVault("one", "phrase test non réelle", JSON.stringify(altered))).rejects.toThrow();
    await expect(createGiftVault("one", "trop court")).rejects.toThrow();
  });

  it("sépare zéro, solde inconnu, centimes exacts et saisies invalides", () => {
    expect(parseGiftBalance("")).toBeNull();
    expect(parseGiftBalance("0")).toBe(0);
    expect(parseGiftBalance("29,05")).toBe(2905);
    expect(parseGiftBalance("12.9")).toBe(1290);
    for (const invalid of ["-1", "3,999", "99e3", "1000001"]) expect(() => parseGiftBalance(invalid)).toThrow();
  });

  it("détecte échéance inconnue, proche et dépassée à la journée près", () => {
    const today = "2026-12-13";
    expect(validGiftDate("2027-02-29")).toBe(false);
    expect(validGiftDate("2028-02-29")).toBe(true);
    expect(giftCardExpiryStatus("", today)).toBe("unknown");
    expect(giftCardExpiryStatus("2026-12-12", today)).toBe("expired");
    expect(giftCardExpiryStatus(today, today)).toBe("soon");
    expect(giftCardExpiryStatus("2027-01-12", today)).toBe("soon");
    expect(giftCardExpiryStatus("2027-01-13", today)).toBe("valid");
  });
});

import { z } from "zod";

export const GIFT_CARD_ISSUERS = {
  carrefour: { label: "Carrefour", url: "https://www.carrefour.fr/services/cartes-cadeaux/solde" },
  illicado: { label: "Illicado", url: "https://www.illicado.com/consultation-solde-carte" },
  other: { label: "Autre enseigne", url: null }
} as const;

export const MAX_CARDS = 50;
export const MIN_PASSPHRASE = 12;
const rounds = 600_000;
const utf8 = new TextEncoder();
const utf8Decode = new TextDecoder("utf-8", { fatal: true });

export function validGiftDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01") return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const optionalDay = z.string().refine(value => value === "" || validGiftDate(value));
export const giftCardSchema = z.object({
  id: z.uuid(),
  issuer: z.enum(["carrefour", "illicado", "other"]),
  label: z.string().trim().min(1).max(64),
  number: z.string().regex(/^[A-Za-z0-9]{4,48}$/),
  pin: z.string().regex(/^[A-Za-z0-9]{1,24}$/),
  balanceCents: z.number().int().min(0).max(100_000_000).nullable(),
  expiry: optionalDay,
  checked: optionalDay
});
export type GiftCard = z.infer<typeof giftCardSchema>;
const cardsSchema = z.array(giftCardSchema).max(MAX_CARDS)
  .refine(cards => new Set(cards.map(card => card.id)).size === cards.length);
const b64 = /^[A-Za-z0-9+/]+={0,2}$/;
const envelopeSchema = z.object({
  v: z.literal(1),
  salt: z.string().length(24).regex(b64),
  iv: z.string().length(16).regex(b64),
  cipher: z.string().min(24).max(150_000).regex(b64)
});
type Envelope = z.infer<typeof envelopeSchema>;
type VaultKey = { key: CryptoKey; salt: string };

export function parseGiftBalance(input: string): number | null {
  const clean = input.trim();
  if (!clean) return null;
  if (!/^\d{1,7}(?:[,.]\d{1,2})?$/.test(clean)) throw new Error("Indique un solde en euros (ex. 24,50).");
  const [whole, fraction = ""] = clean.replace(",", ".").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (cents > 100_000_000) throw new Error("Le solde indiqué est trop élevé.");
  return cents;
}

export function giftCardExpiryStatus(expiry: string, today: string) {
  if (!expiry) return "unknown";
  const delta = (Date.parse(expiry) - Date.parse(today)) / 86_400_000;
  return delta < 0 ? "expired" : delta <= 30 ? "soon" : "valid";
}

export const vaultStorageKey = (ownerId: string) => "digitpro.gift-cards.v1:" + ownerId;
const toB64 = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""));
const fromB64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const aad = (scope: string) => utf8.encode("DigitPro:gift-cards:v1:" + scope);

async function makeKey(passphrase: string, salt: string): Promise<VaultKey> {
  const material = await crypto.subtle.importKey("raw", utf8.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: fromB64(salt), iterations: rounds },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
  return { key, salt };
}

export async function sealGiftCards(scope: string, session: VaultKey, cards: GiftCard[]) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const content = utf8.encode(JSON.stringify(cardsSchema.parse(cards)));
  try {
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(scope) }, session.key, content);
    return JSON.stringify({ v: 1, salt: session.salt, iv: toB64(iv), cipher: toB64(new Uint8Array(cipher)) } satisfies Envelope);
  } finally { content.fill(0); }
}

export async function createGiftVault(scope: string, passphrase: string) {
  if (passphrase.length < MIN_PASSPHRASE || passphrase.length > 200) throw new Error("Invalid passphrase");
  const session = await makeKey(passphrase, toB64(crypto.getRandomValues(new Uint8Array(16))));
  return { session, sealed: await sealGiftCards(scope, session, []) };
}

export async function openGiftVault(scope: string, passphrase: string, sealed: string) {
  if (sealed.length > 155_000 || passphrase.length > 200) throw new Error("Invalid vault");
  const data = envelopeSchema.parse(JSON.parse(sealed));
  if (fromB64(data.salt).length !== 16 || fromB64(data.cipher).length < 16) throw new Error("Invalid vault");
  const session = await makeKey(passphrase, data.salt);
  const bytes = new Uint8Array(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(data.iv), additionalData: aad(scope) }, session.key, fromB64(data.cipher)
  ));
  try { return { session, cards: cardsSchema.parse(JSON.parse(utf8Decode.decode(bytes))) }; }
  finally { bytes.fill(0); }
}

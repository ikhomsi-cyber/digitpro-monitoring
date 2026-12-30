import type { BankinPiloteRow } from "../pilote";

const norm = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

export const GENERIC_INSTANT_TRANSFER_LABEL = "Virement Instantane";
export type ReimbursementKind = "ik" | "ndf";
type ReimbursementLabel = { kind: ReimbursementKind; detail: "generic" | "identified" };

/**
 * Only positive reimbursements with an explicit DigitPro category qualify.
 * A generic pending bank label and a settled, positively identified label may
 * describe the same transfer. Other payments remain separate, even at the
 * same date and amount.
 */
export function reimbursementLabel(row: Pick<BankinPiloteRow, "amount" | "subCategory" | "label">): ReimbursementLabel | null {
  if (!Number.isFinite(row.amount) || row.amount <= 0 || !row.label) return null;
  const category = norm(row.subCategory);
  const label = norm(row.label);
  if (!/\bdigitpro\b/.test(category)) return null;
  const kind = /\bik\b/.test(category) ? "ik" : /\bndf\b/.test(category) ? "ndf" : null;
  if (!kind || (/\bik\b/.test(category) && /\bndf\b/.test(category))) return null;
  if (label === norm(GENERIC_INSTANT_TRANSFER_LABEL)) return { kind, detail: "generic" };
  if (!/^(?:virement(?: instantane)?(?: vir inst)?|vir inst) digitpro(?: consulting)?\b/.test(label)) return null;
  const identified = kind === "ik" ? /\b(?:ik|(?:indemnites?|frais) kilometriques?)\b/.test(label)
    : /\b(?:ndf|notes? de frais)\b/.test(label);
  return identified ? { kind, detail: "identified" } : null;
}

/**
 * The alias is a SHA-256 of date, cent amount, the generic Bankin description,
 * and the exact source-account name. Legacy generic rows already have this
 * identity; legacy detailed rows without an alias cannot be guessed.
 */
export function reimbursementAliasKey(row: BankinPiloteRow): string | null {
  const match = reimbursementLabel(row);
  if (!match) return null;
  const alias = row.reimbursementAlias ?? (match.detail === "generic" ? row.identity : undefined);
  return alias && /^[a-f0-9]{64}$/.test(alias) ? `${match.kind}:${alias}` : null;
}

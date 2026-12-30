import {confirmedCarrefourPair} from "./confirmed-duplicates";
import { reimbursementAliasKey, reimbursementLabel } from "./reimbursement-reconciliation";
import { buildBankinPiloteSnapshot, type BankinPiloteRow, type BankinPiloteSnapshot } from "@/lib/pilote";

export class PiloteHistoryError extends Error {}

/** Refresh matched Bankin source categories and append missing occurrences without dropping history. */
export function mergeBankinPiloteSnapshots(previous: BankinPiloteSnapshot | null, incoming: BankinPiloteSnapshot, options: {missingOnly?: boolean} = {}): BankinPiloteSnapshot {
  if (!incoming.rows) throw new PiloteHistoryError("Le détail de cet export Bankin est manquant.");
  if (!previous) return incoming;
  if (!previous.rows) {
    // One-time initialization: retain the old aggregate as an archive, not as extra transactions.
    return { ...incoming, legacyBackup: previous };
  }
  const key = (row: BankinPiloteRow) => row.identity ?? JSON.stringify([row.date, Math.round(row.amount * 100), row.parentCategory, row.subCategory, row.hidden]);
  const available = new Map<string, number[]>();
  previous.rows.forEach((row, index) => {
    const positions = available.get(key(row)) ?? [];
    positions.push(index); available.set(key(row), positions);
  });
  // Index possible label enrichments, separately from exact identities.
  // Never match a generic/detailed pair if both are independently present
  // in the incoming export or if the correspondence is ambiguous.
  const aliasPositions = new Map<string, number[]>();
  previous.rows.forEach((row, index) => {
    const alias = reimbursementAliasKey(row);
    if (!alias) return;
    const positions = aliasPositions.get(alias) ?? [];
    positions.push(index); aliasPositions.set(alias, positions);
  });
  const incomingAliases = new Map<string, number>();
  const incomingExact = new Set(incoming.rows.map(key));
  for (const row of incoming.rows) {
    const alias = reimbursementAliasKey(row);
    if (alias) incomingAliases.set(alias, (incomingAliases.get(alias) ?? 0) + 1);
  }
  const confirmed=confirmedCarrefourPair(previous.rows,incoming.rows);
  const reverse=confirmedCarrefourPair(incoming.rows,previous.rows);
  const confirmedIndex=confirmed?previous.rows.indexOf(confirmed.old):-1;
  const used=new Set<number>();
  const replacements = new Map<number, BankinPiloteRow>();
  const added: BankinPiloteRow[] = [];
  const excluded = new Set(previous.excludedRowIdentities ?? []);
  for (const row of incoming.rows) {
    if (row.identity && excluded.has(row.identity)) continue;
    let index = available.get(key(row))?.shift();
    while(index!==undefined&&used.has(index))index=available.get(key(row))?.shift();
    const dateCorrection=index===undefined&&confirmed?.current===row&&confirmedIndex>=0&&!used.has(confirmedIndex);
    if(dateCorrection)index=confirmedIndex;
    if(index===undefined&&reverse?.old===row)continue;
    let labelEnrichment = false;
    if (index === undefined) {
      const alias = reimbursementAliasKey(row);
      const positions = alias ? aliasPositions.get(alias) ?? [] : [];
      const incomingLabel = reimbursementLabel(row);
      const opposite = positions.filter(position => {
        const saved = previous.rows![position];
        return !used.has(position) && !incomingExact.has(key(saved)) &&
          saved.date === row.date && Math.round(saved.amount * 100) === Math.round(row.amount * 100) &&
          reimbursementLabel(saved)?.detail !== incomingLabel?.detail;
      });
      if (opposite.length) {
        if (positions.length !== 1 || incomingAliases.get(alias!) !== 1 || opposite.length !== 1) {
          throw new PiloteHistoryError("Rapprochement ambigu des remboursements DigitPro : plusieurs opérations similaires. Le bilan précédent est conservé.");
        }
        index = opposite[0]; labelEnrichment = true;
      }
    }
    if (index === undefined) { added.push(row); continue; }
    used.add(index);
    const saved = previous.rows[index];
    if(dateCorrection){
      if(saved.identity&&excluded.has(saved.identity))continue;
      if(!options.missingOnly)replacements.set(index,{...row,sourceRow:saved.sourceRow});
      continue;
    }
    if (labelEnrichment) {
      if (saved.identity && excluded.has(saved.identity)) continue;
      // Preserve source data in missing-only imports, and prefer the richer
      // label in a normal import. The alias survives subsequent reimports.
      const richer = !options.missingOnly && reimbursementLabel(row)?.detail === "identified" ? row : saved;
      const alias = row.reimbursementAlias ?? saved.reimbursementAlias;
      if (richer !== saved || (alias && alias !== saved.reimbursementAlias)) {
        replacements.set(index, { ...richer, sourceRow: saved.sourceRow, ...(alias ? { reimbursementAlias: alias } : {}) });
      }
      continue;
    }
    if(row.identity&&saved.identity===row.identity&&(saved.date!==row.date||Math.round(saved.amount*100)!==Math.round(row.amount*100))){
      throw new PiloteHistoryError("L’identité d’une opération Bankin est incohérente. Le bilan précédent est conservé.");
    }
    // Only a stable identity can carry category/visibility corrections from Bankin.
    // Never reconcile distinct payments on amount/date alone.
    const needsAlias = row.identity === saved.identity && !!row.reimbursementAlias && !saved.reimbursementAlias;
    if (needsAlias && !(saved.identity && excluded.has(saved.identity))) {
      replacements.set(index, { ...saved, reimbursementAlias: row.reimbursementAlias });
    }
    if (!options.missingOnly && row.identity && (saved.parentCategory !== row.parentCategory || saved.subCategory !== row.subCategory || saved.hidden !== row.hidden)) {
      if (saved.date !== row.date || Math.round(saved.amount * 100) !== Math.round(row.amount * 100)) {
        throw new PiloteHistoryError("L’identité d’une opération Bankin est incohérente. Le bilan précédent est conservé.");
      }
      replacements.set(index, { ...(replacements.get(index) ?? saved), parentCategory: row.parentCategory, subCategory: row.subCategory, hidden: row.hidden });
    }
  }
  if (!added.length && !replacements.size) return previous;
  // Preserve missing history; update only matched source fields and append new occurrences.
  const rows = [...previous.rows.map((row, index) => replacements.get(index) ?? row), ...added]
    .map((row, index) => ({ ...row, sourceRow: index + 2 }));
  return { ...buildBankinPiloteSnapshot(rows, incoming.sourceFilename, incoming.fileHash), legacyBackup: previous.legacyBackup, ...(previous.excludedRowIdentities?.length ? { excludedRowIdentities: previous.excludedRowIdentities } : {}) };
}

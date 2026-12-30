import { reimbursementLabel } from "./reimbursement-reconciliation";
import type {BankinPiloteRow} from '../pilote';
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const candidate=(row:BankinPiloteRow,date:string)=>row.date===date&&Math.round(row.amount*100)===-20000&&norm(row.subCategory)==='carrefour'&&!!row.label&&/\bbankin\b/.test(norm(row.label))&&/\bcb\b/.test(norm(row.label));
/** Owner-reported 03/11 payment: the identical 04/11 description is the booked version.
 * Narrow confirmation only. Equal amounts or nearby dates alone never establish a duplicate.
 */
export function confirmedCarrefourPair(oldRows:readonly BankinPiloteRow[],currentRows:readonly BankinPiloteRow[]){
 const old=oldRows.filter(row=>candidate(row,'2026-11-03')),current=currentRows.filter(row=>candidate(row,'2026-11-04'));
 return old.length===1&&current.length===1&&norm(old[0].label!)===norm(current[0].label!)?{old:old[0],current:current[0]}:null;
}

/** Owner-confirmed November IK total of 986 euros counted twice.
 * Apply only to exactly two 493-euro IK credits; keep source records intact.
 */
export function confirmedNovemberIkDuplicate(rows:readonly BankinPiloteRow[]){
 const candidates=rows.filter(row=>row.date.startsWith('2026-11-')&&Math.round(row.amount*100)===49300&&/\bdigitpro\b/.test(norm(`${row.parentCategory} ${row.subCategory}`))&&/\bik\b/.test(norm(`${row.parentCategory} ${row.subCategory}`)));
 if(candidates.length!==2)return null;
 return [...candidates].sort((a,b)=>a.date.localeCompare(b.date)||a.sourceRow-b.sourceRow)[0];
}

/** Owner-confirmed November NDF total of 820.06 euros counted twice. */
export function confirmedNovemberNdfDuplicate(rows:readonly BankinPiloteRow[]){
 const candidates=rows.filter(row=>row.date.startsWith('2026-11-')&&Math.round(row.amount*100)===41003&&/\bdigitpro\b/.test(norm(`${row.parentCategory} ${row.subCategory}`))&&/\bndf\b/.test(norm(`${row.parentCategory} ${row.subCategory}`)));
 if(candidates.length!==2)return null;
 return [...candidates].sort((a,b)=>a.date.localeCompare(b.date)||a.sourceRow-b.sourceRow)[0];
}

/** Reconciled against two Bankin exports and a single Qonto debit for each
 * 05/12/2026 reimbursement. Preserve both source rows, exclude only the older
 * generic representation from every report. Never apply to ambiguous groups.
 */
export function confirmedDecemberReimbursementDuplicates(rows: readonly BankinPiloteRow[]): BankinPiloteRow[] {
 const result: BankinPiloteRow[] = [];
 // These exact source identities were calculated from the two actual
 // exports (date, amount, description and source account). They protect
 // equally priced transfers on other accounts from this one-off repair.
 for(const [kind,amount,oldIdentity,currentIdentity] of [
  ["ik",57173,"0c6a8dff211ce59a5c31db1c5d4ee5796bf297148f796df2756d4d42af7506e0","447e97c67579b221e7659f30b9972be2934426153756d32f7f3d68a572799f74"],
  ["ndf",54670,"d7d90bfd529b9605694fb1ab94921e9a724f1c4f633fe58451ab2c5ce7f02249","ec4073d1ba04385ee876cb016910df582d4b1e17d2a2e71282ae07ce5163d242"]
 ] as const) {
  const candidates = rows.filter(row => row.date === "2026-12-05" && Math.round(row.amount * 100) === amount && reimbursementLabel(row)?.kind === kind);
  if (candidates.length !== 2) continue;
  const generic = candidates.find(row => reimbursementLabel(row)?.detail === "generic");
  const identified = candidates.find(row => reimbursementLabel(row)?.detail === "identified");
  if (generic?.identity === oldIdentity && identified?.identity === currentIdentity) result.push(generic);
 }
 return result;
}

import { isPiloteReportRow, type BankinPiloteRow } from "../pilote";
import { confirmedDecemberReimbursementDuplicates, confirmedNovemberIkDuplicate, confirmedNovemberNdfDuplicate } from "./confirmed-duplicates";
import { reimbursementAliasKey, reimbursementLabel } from "./reimbursement-reconciliation";

export type PiloteReimbursementAudit = {
  month: string;
  correctedIkCount: number;
  correctedIkEur: number;
  correctedNdfCount: number;
  correctedNdfEur: number;
  ambiguousGroups: number;
}[];

/** Only counts and amounts leave the server; no raw labels, account hashes,
 * transaction identities or Bankin source material. Potential matches are
 * signals for review, never treated as proven duplicate credits. */
export function buildPiloteReimbursementAudit(rows: BankinPiloteRow[]): PiloteReimbursementAudit {
  const eligible=rows.filter(isPiloteReportRow);
  const exclusions=new Set([confirmedNovemberIkDuplicate(eligible),confirmedNovemberNdfDuplicate(eligible),...confirmedDecemberReimbursementDuplicates(eligible)].filter((r):r is BankinPiloteRow=>!!r));
  const months=new Map<string,PiloteReimbursementAudit[number]>();
  const getMonth=(month:string)=>{
    const existing=months.get(month);
    if(existing)return existing;
    const next={month,correctedIkCount:0,correctedIkEur:0,correctedNdfCount:0,correctedNdfEur:0,ambiguousGroups:0};
    months.set(month,next);
    return next;
  };
  for (const row of exclusions) {
    const m=getMonth(row.date.slice(0,7));
    const isIk=/\bik\b/i.test(row.subCategory);
    if (isIk) {m.correctedIkCount++;m.correctedIkEur+=Math.round(row.amount*100);}
    else {m.correctedNdfCount++;m.correctedNdfEur+=Math.round(row.amount*100);}
  }
  const groups=new Map<string,{generic:BankinPiloteRow[];identified:BankinPiloteRow[]}>();
  for (const row of eligible) {
    if(exclusions.has(row))continue;
    const match=reimbursementLabel(row);
    if(!match)continue;
    const key=`${row.date}:${Math.round(row.amount*100)}:${match.kind}`;
    const group=groups.get(key)??{generic:[],identified:[]};
    group[match.detail].push(row);groups.set(key,group);
  }
  for(const [key,group] of groups) {
    // When either old account alias is unavailable this is only an
    // ambiguity signal. Different known account aliases are not a match.
    if(group.generic.some(g=>group.identified.some(i=>{
      const a=reimbursementAliasKey(g),b=reimbursementAliasKey(i);
      return !a||!b||a===b;
    })))getMonth(key.slice(0,7)).ambiguousGroups++;
  }
  return [...months.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(m=>({...m,correctedIkEur:m.correctedIkEur/100,correctedNdfEur:m.correctedNdfEur/100}));
}

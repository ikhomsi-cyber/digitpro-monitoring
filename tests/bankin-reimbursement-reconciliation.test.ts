import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseBankinPiloteWorkbook } from "@/lib/bankin/parse-xlsx";
import { mergeBankinPiloteSnapshots } from "@/lib/bankin/merge-pilote";
import { buildBankinPiloteSnapshot, buildPiloteMonths, filterPiloteReportRows } from "@/lib/pilote";
import { buildPiloteDaily } from "@/lib/bankin/pilote-daily";
import { confirmedDecemberReimbursementDuplicates } from "@/lib/bankin/confirmed-duplicates";
import type { BankinPiloteRow } from "@/lib/pilote";

const hdr = ["Date", "Description", "Compte", "Montant", "Catégorie", "Sous-Catégorie", "Note", "Pointée"];
const generic = "Virement Instantane";
const ik = "Virement Instantane Vir Inst Digitpro Consulting Indemnites Kilometriques";
const ndf = "Virement Instantane Vir Inst Digitpro Consulting Note De Frais";
const row = (label: string, account = "Compte synthétique A", amount = 321.23, category = "DigitPro Consulting IK", date = "07/08/2026") =>
  [date, label, account, amount, "Entrées d'argent", category, "", false];
function parse(lines: unknown[][]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([hdr,...lines]),"Synthetic");
  return parseBankinPiloteWorkbook(XLSX.write(wb,{type:"array",bookType:"xlsx"}));
}
function snap(lines: unknown[][]) { return buildBankinPiloteSnapshot(parse(lines),"synthetic.xlsx","synthetic"); }
const total = (s: ReturnType<typeof snap>) => s.months.reduce((p,m) => p+m.income,0);
describe("account-scoped reimbursement label reconciliation", () => {
  it("does not append a settled transfer to a legacy generic row in either import mode", () => {
    const original = snap([row(generic)]);
    delete original.rows![0].reimbursementAlias;
    const updated = snap([row(ik)]);
    expect(original.rows![0].identity).not.toBe(updated.rows![0].identity);
    expect(updated.rows![0].reimbursementAlias).toBe(original.rows![0].identity);
    for(const missingOnly of [true,false]) {
      const result = mergeBankinPiloteSnapshots(original,updated,{missingOnly});
      expect(result.rows).toHaveLength(1);
      expect(total(result)).toBe(321.23);
      expect(result.rows![0].label).toBe(missingOnly?generic:ik);
      expect(mergeBankinPiloteSnapshots(result,updated,{missingOnly}).rows).toHaveLength(1);
      expect(mergeBankinPiloteSnapshots(result,original,{missingOnly}).rows).toHaveLength(1);
    }
    expect(original.rows![0].label).toBe(generic);
  });
  it("matches NDF label enrichment without touching a different IK", () => {
    const original=snap([row(generic,"Compte A",99,"DigitPro Consulting NDF"),row(ik,"Compte A",99)]);
    const revised=snap([row(ndf,"Compte A",99,"DigitPro Consulting NDF"),row(ik,"Compte A",99)]);
    const merged=mergeBankinPiloteSnapshots(original,revised,{missingOnly:true});
    expect(merged.rows).toHaveLength(2);
    expect(total(merged)).toBe(198);
  });
  it("keeps two different accounts, dates, types and opposite signs distinct", () => {
    const original=snap([row(generic)]);
    for(const changed of [
      row(ik,"Compte synthétique B"),row(ik,"Compte synthétique A",321.23,"DigitPro Consulting IK","08/08/2026"),
      row(ndf,"Compte synthétique A",321.23,"DigitPro Consulting NDF"),row(ik,"Compte synthétique A",-321.23)
    ]) expect(mergeBankinPiloteSnapshots(original,snap([changed])).rows).toHaveLength(2);
  });
  it("keeps different identified references and independent rows in the same export",()=>{
    const original=snap([row(ik)]);
    const distinct=snap([row(ik+" régularisation")]);
    expect(mergeBankinPiloteSnapshots(original,distinct).rows).toHaveLength(2);
    const previous=snap([row(generic)]);
    const two=snap([row(generic),row(ik)]);
    expect(mergeBankinPiloteSnapshots(previous,two).rows).toHaveLength(2);
    expect(total(mergeBankinPiloteSnapshots(previous,two))).toBe(642.46);
  });
  it("rejects ambiguous historical matching instead of inventing or deleting a credit",()=>{
    const previous=snap([row(generic)]);
    const next=snap([row(ik),row(ik)]);
    expect(()=>mergeBankinPiloteSnapshots(previous,next)).toThrow("Rapprochement ambigu");
    expect(total(previous)).toBe(321.23);
  });
  it("learns an alias on an exact legacy settled row without changing its source label",()=>{
    const previous=snap([row(ik)]); delete previous.rows![0].reimbursementAlias;
    const updated=mergeBankinPiloteSnapshots(previous,snap([row(ik)]),{missingOnly:true});
    expect(updated.rows![0].label).toBe(ik);
    expect(updated.rows![0].reimbursementAlias).toBeTruthy();
    expect(mergeBankinPiloteSnapshots(updated,snap([row(generic)]),{missingOnly:true}).rows).toHaveLength(1);
  });
  it("does not resurrect a deliberately excluded reimbursement",()=>{
    const previous=snap([row(generic)]); previous.rows![0].hidden=true;
    previous.excludedRowIdentities=[previous.rows![0].identity!];
    const merged=mergeBankinPiloteSnapshots(previous,snap([row(ik)]));
    expect(merged.rows).toHaveLength(1);
    expect(merged.rows![0].hidden).toBe(true);
    expect(buildPiloteMonths(merged.rows!)).toEqual([]);
  });
  it("does not match generic transfers without a verified category or with the wrong identified kind",()=>{
    const original=snap([row(generic,"Compte synthétique A",321.23,"Extra")]);
    expect(mergeBankinPiloteSnapshots(original,snap([row(ik)])).rows).toHaveLength(2);
    expect(mergeBankinPiloteSnapshots(snap([row(generic)]),snap([row(ndf)])).rows).toHaveLength(2);
  });
});
describe("confirmed December report correction",()=>{
  // Synthetic rows with the four specifically confirmed source identities.
  // Never read real account records in tests.
  const credit=(sourceRow:number,amount:number,label:string,identity:string,subCategory:string): BankinPiloteRow =>
    ({sourceRow,date:"2026-12-05",amount,label,identity,parentCategory:"Entrées d'argent",subCategory,hidden:false});
  const entries = [
    credit(2,571.73,generic,"0c6a8dff211ce59a5c31db1c5d4ee5796bf297148f796df2756d4d42af7506e0","DigitPro Consulting IK"),
    credit(3,571.73,ik,"447e97c67579b221e7659f30b9972be2934426153756d32f7f3d68a572799f74","DigitPro Consulting IK"),
    credit(4,546.70,generic,"d7d90bfd529b9605694fb1ab94921e9a724f1c4f633fe58451ab2c5ce7f02249","DigitPro Consulting NDF"),
    credit(5,546.70,ndf,"ec4073d1ba04385ee876cb016910df582d4b1e17d2a2e71282ae07ce5163d242","DigitPro Consulting NDF"),
  ];
  it("removes precisely the proven 1,118.43 excess from reports, not the underlying records",()=>{
    expect(confirmedDecemberReimbursementDuplicates(entries)).toEqual([entries[0],entries[2]]);
    expect(filterPiloteReportRows(entries)).toEqual([entries[1],entries[3]]);
    const snapshot=buildBankinPiloteSnapshot(entries,"synthetic.xlsx","hash");
    expect(snapshot.rows).toHaveLength(4);
    expect(snapshot.months[0]).toMatchObject({income:1118.43,count:2});
    expect(buildPiloteDaily(snapshot)?.["2026-12"][4].income).toBe(1118.43);
    expect(buildPiloteMonths(filterPiloteReportRows(entries))[0].income).toBe(1118.43);
  });
  it("preserves a lone reimbursement, a third occurrence, or unconfirmed identities",()=>{
    expect(confirmedDecemberReimbursementDuplicates([entries[0]])).toEqual([]);
    expect(confirmedDecemberReimbursementDuplicates([entries[0],entries[1],{...entries[0],sourceRow:9}])).toEqual([]);
    expect(confirmedDecemberReimbursementDuplicates([entries[0],{...entries[1],identity:"unverified"}])).toEqual([]);
  });
});

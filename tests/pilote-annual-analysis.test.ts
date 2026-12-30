import { expect,it } from "vitest";
import { buildPiloteMonths, filterPiloteIncome, addPiloteMoroccoRent, type BankinPiloteRow } from "@/lib/pilote";
import { buildPiloteAnnualAnalysis } from "@/lib/bankin/pilote-annual-analysis";
import { buildPiloteReimbursementAudit } from "@/lib/bankin/pilote-reimbursement-audit";
const row=(sourceRow:number,date:string,amount:number,parentCategory:string,subCategory:string,extra:Partial<BankinPiloteRow>={}):BankinPiloteRow=>({sourceRow,date,amount,parentCategory,subCategory,hidden:false,...extra});
it("compares mutually exclusive outflows, counts compensating income once, and separates savings",()=>{
 const months=buildPiloteMonths([
  row(1,"2025-01-02",600,"Entrées d'argent","DigitPro Consulting IK"),
  row(2,"2025-01-02",-1000,"Logement","Loyer"),
  row(3,"2025-01-02",-50,"Divers","Imprévu"),
  row(4,"2025-01-02",-100,"Impôts","IR"),
  row(5,"2025-01-02",-500,"Banque","Épargne"),
  row(6,"2025-01-02",-200,"Voyages","Vacances"),
  row(7,"2025-02-02",-9000,"Logement","Loyer"), // out-of-scope prior month
  row(8,"2026-01-02",900,"Entrées d'argent","DigitPro Consulting IK"),
  row(9,"2026-01-02",-1100,"Logement","Loyer"),
  row(10,"2026-01-02",-100,"Divers","Imprévu"),
  row(11,"2026-01-02",-100,"Impôts","IR"),
  row(12,"2026-01-02",-1000,"Banque","Épargne"),
  row(13,"2026-01-02",-300,"Voyages","Vacances")
 ]).map(filterPiloteIncome).map(addPiloteMoroccoRent);
 const report=buildPiloteAnnualAnalysis(months,"2026")!;
 expect(report.monthCount).toBe(1);
 expect(report.priorMonthCount).toBe(1);
 expect(report.current).toMatchObject({income:1200,essential:1100,essentialNet:100,withoutSavings:1600,savings:1000});
 expect(report.prior).toMatchObject({income:900,essential:1000,essentialNet:-100,withoutSavings:1350,savings:500});
 expect(report.viewRows.find(r=>r.key==="essential")).toMatchObject({amount:1100,previous:1000,delta:100,percent:10});
 expect(report.monthly[0]).toMatchObject({income:1200,expenses:1100,net:100});
 expect(report.monthlyNet).toBe(100);
 expect(report.current.families.find(r=>r.id==="transport")).toMatchObject({income:900});
});
it("does not compare an incomplete prior year or invent zeros for a missing period",()=>{
 const months=buildPiloteMonths([row(1,"2025-02-02",-10,"Logement","Loyer"),row(2,"2026-01-02",-20,"Logement","Loyer"),row(3,"2026-02-02",-20,"Logement","Loyer")]);
 const report=buildPiloteAnnualAnalysis(months,"2026")!;
 expect(report.prior).toBeNull();
 expect(report.viewRows.every(r=>r.delta===null)).toBe(true);
 expect(report.monthlyNet).toBe(-20);
 expect(buildPiloteAnnualAnalysis(months,"2024")).toBeNull();
});
it("reports confirmed exclusions and warns about possible matches without exposing original records",()=>{
 const rows=[
 row(1,"2026-11-03",493,"Entrées","DigitPro IK"),
 row(2,"2026-11-04",493,"Entrées","DigitPro IK"),
 row(3,"2026-11-03",410.03,"Entrées","DigitPro NDF"),
 row(4,"2026-11-04",410.03,"Entrées","DigitPro NDF"),
 row(5,"2027-01-03",345,"Entrées","DigitPro Consulting IK",{label:"Virement Instantane",identity:"a".repeat(64)}),
 row(6,"2027-01-03",345,"Entrées","DigitPro Consulting IK",{label:"Virement Instantane Vir Inst Digitpro Consulting Indemnites Kilometriques",reimbursementAlias:"a".repeat(64),identity:"b".repeat(64)}),
 row(7,"2027-02-03",123,"Entrées","DigitPro Consulting NDF",{label:"Virement Instantane",identity:"c".repeat(64)}),
 row(8,"2027-02-03",123,"Entrées","DigitPro Consulting NDF",{label:"Virement Instantane Vir Inst Digitpro Consulting Note De Frais",reimbursementAlias:"d".repeat(64),identity:"e".repeat(64)})
 ];
 const result=buildPiloteReimbursementAudit(rows);
 expect(result).toEqual([
 {month:"2026-11",correctedIkCount:1,correctedIkEur:493,correctedNdfCount:1,correctedNdfEur:410.03,ambiguousGroups:0},
 {month:"2027-01",correctedIkCount:0,correctedIkEur:0,correctedNdfCount:0,correctedNdfEur:0,ambiguousGroups:1},
 ]);
 expect(JSON.stringify(result)).not.toContain("Virement");
 expect(JSON.stringify(result)).not.toContain("identity");
 expect(rows).toHaveLength(8);
});

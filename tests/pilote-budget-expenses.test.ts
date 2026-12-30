import {describe,it,expect} from "vitest";
import {buildPiloteMonths,buildPiloteCompensations,filterPiloteExpenses,filterPiloteIncome,buildPiloteYear,type BankinPiloteRow} from "@/lib/pilote";
import {budgetExpenseRules,reconcileBudgetExpenses} from "@/lib/bankin/budget-expense-reconciliation";
import {buildPiloteReimbursementAudit} from "@/lib/bankin/pilote-reimbursement-audit";
const row=(sourceRow:number,date:string,amount:number,parentCategory:string,subCategory:string,extra:Partial<BankinPiloteRow>={}):BankinPiloteRow=>({sourceRow,date,amount,parentCategory,subCategory,hidden:false,...extra});
describe("Budget expense reconciliation",()=>{
 it("excludes only the distinct, matched representation alongside a source anchor",()=>{
  const rule=budgetExpenseRules[0];
  const anchor=row(1,rule.date,rule.amount/100,rule.parent,rule.category,{identity:rule.identity,label:"CB Relais La Vaudoi"});
  const variant=row(2,"2026-11-14",rule.amount/100,rule.parent,rule.category,{identity:"other-synthetic",label:"CB Relais La Vaudoi Houilles"});
  const unrelated=row(3,"2026-11-25",rule.amount/100,rule.parent,rule.category,{identity:"unrelated",label:"CB Carrefour DAC"});
  const originals=[anchor,variant,unrelated];
  expect(reconcileBudgetExpenses(originals).exclusions).toEqual([variant]);
  expect(buildPiloteMonths(originals)[0].expenses).toBe(100.02);
  expect(buildPiloteReimbursementAudit(originals)[0]).toMatchObject({correctedExpenseCount:1,correctedExpenseEur:50.01});
  expect(anchor.hidden).toBe(false);expect(variant.hidden).toBe(false);
  expect(reconcileBudgetExpenses([variant,unrelated]).exclusions).toEqual([]);
  expect(reconcileBudgetExpenses([anchor,variant,{...variant,identity:"third",sourceRow:4}]).exclusions).toEqual([]);
  expect(reconcileBudgetExpenses([anchor,{...anchor,sourceRow:5}]).exclusions).toEqual([]);
 });
 it("handles all four exact observed production source pairs with changed dates and labels",()=>{
  const rows=budgetExpenseRules.flatMap(rule=>[
   row(rule.previousRow,rule.previousDate,rule.amount/100,rule.parent,rule.category,{identity:"old-"+rule.previousRow,label:"Previously imported description"}),
   row(rule.currentRow,rule.date,rule.amount/100,rule.parent,rule.category,{identity:rule.identity,label:"Updated bank description"})
  ]);
  expect(reconcileBudgetExpenses(rows).exclusions.map(r=>r.sourceRow)).toEqual(budgetExpenseRules.map(r=>r.previousRow));
  expect(reconcileBudgetExpenses(rows).exclusions.reduce((n,r)=>n+Math.round(-r.amount*100),0)).toBe(24578);
 });
 it("separates everyday transport, restaurant and travel, including all normal upkeep, without altering totals",()=>{
  const month=buildPiloteMonths([
   row(1,"2027-01-03",-80,"Auto & Transports","Carburant"),row(2,"2027-01-03",-120,"Auto & Transports","Entretien véhicule"),
   row(3,"2027-01-03",-200,"Auto & Transports","Billets d'avion"),row(4,"2027-01-03",-300,"Auto & Transports","Réparation carrosserie"),
   row(5,"2027-01-03",-40,"Voyage Lyon","Transport"),row(6,"2027-01-03",-20,"Alimentation & Restau.","Fast foods"),
   row(7,"2027-01-03",-100,"Alimentation & Restau.","Carrefour"),row(8,"2027-01-03",400,"Entrées","DigitPro Consulting IK"),
   row(9,"2027-01-03",100,"Entrées","Extra",{label:"Virement Sekkat Meryeme"}),row(10,"2027-01-03",120,"Entrées","Extra",{label:"Prime Parrainage"})])[0];
  const essential=filterPiloteExpenses(filterPiloteIncome(month),"essential");
  expect(essential.expenses).toBe(300);
  expect(filterPiloteExpenses(month,"travel").expenses).toBe(240);
  expect(filterPiloteExpenses(month,"secondary").expenses).toBe(320);
  expect(buildPiloteCompensations(essential).find(f=>f.id==="transport")).toMatchObject({expenses:200,income:400,balance:200});
  expect(buildPiloteCompensations(essential).find(f=>f.id==="food")).toMatchObject({expenses:100,income:100,balance:0});
  expect(buildPiloteCompensations(month).find(f=>f.id==="transport")?.expenses).toBe(200);
  expect(buildPiloteYear([month],"2027")?.expenses).toBe(860);
 });
 it("retains another same-amount debit or ambiguous reclassification rather than guessing",()=>{
   const rule=budgetExpenseRules[3];
   const a=row(1,rule.date,-129,rule.parent,rule.category,{identity:rule.identity,label:"CB D Wash Aerov"});
   const b=row(2,rule.date,-129,rule.parent,rule.category,{identity:"different",label:"Another merchant"});
   expect(buildPiloteMonths([a,b])[0].expenses).toBe(258);
 });
});
it("restores only the source-reconciled historical contributions with legacy incomplete labels",()=>{
 const rows=[
  row(1,"2026-09-14",400,"Entrées","Extra",{label:"Virement Instantane"}),
  row(2,"2026-09-28",120,"Entrées","Extra",{label:"Virement Instantane"}),
  row(3,"2026-10-02",500,"Entrées","Extra",{label:"Virement Instantane"}),
  row(4,"2026-10-07",100,"Entrées","Extra",{label:"Virement Instantane"}),
  row(5,"2026-11-02",400,"Entrées","Extra",{label:"Vir Inst Sekkat Meryeme"}),
  row(6,"2026-12-12",500,"Entrées","Extra",{label:"Vir Inst Sekkat Meryeme"}),
  row(7,"2026-10-28",100,"Entrées","Extra",{label:"Prime Parrainage"}),
 ];
 const months=buildPiloteMonths(rows).map(filterPiloteIncome);
 expect(months.map(m=>m.income)).toEqual([400,600,400,500]);
 expect(buildPiloteCompensations(buildPiloteYear(months,"2026")!,months).find(f=>f.id==="food")?.income).toBe(1900);
});

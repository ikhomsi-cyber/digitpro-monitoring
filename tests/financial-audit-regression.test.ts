import { expect, it } from "vitest";
import { effectiveRevenueAnalyticsDateIso, computeMetricsFromTransactions, type DashboardTx } from "@/lib/dashboard-metrics";
import { computeTreasuryVerserSnapshot } from "@/lib/treasury-verser";
import { deriveExpenseBucket } from "@/lib/derived-expense-bucket";
import { excludeConfirmedPersonalDuplicates } from "@/lib/supabase/confirmed-personal-duplicates";
import { buildBankinPiloteSnapshot, filterPiloteExpenses, filterPiloteIncome, type BankinPiloteRow } from "@/lib/pilote";
import { buildPiloteDaily, cumulativePiloteDays } from "@/lib/bankin/pilote-daily";
import { buildPiloteTravel } from "@/lib/pilote-travel";
import { mobileCashForecast } from "@/lib/mobile/cash-forecast";
const tx = (date: string, amount: number, label: string, category = "Chiffre d’affaires"): DashboardTx => ({ id: date+label, date, amount, label, category, company:"Qonto", scope:"pro" });
it("preserves the historical late-month grouping but never moves a receipt into another fiscal year", () => {
  const receipt = tx("2026-12-31",22560,"Syrtals");
  expect(effectiveRevenueAnalyticsDateIso(receipt)).toBe("2026-12-31");
  expect(effectiveRevenueAnalyticsDateIso(tx("2026-11-28",1200,"Client"))).toBe("2026-12-01");
  const metrics=computeMetricsFromTransactions([receipt],new Date(2027,0,1));
  expect(metrics.find(m=>m.month==="2026-12")?.revenue).toBe(22560);
  expect(metrics.find(m=>m.month==="2027-01")?.revenue).toBe(0);
  expect(computeTreasuryVerserSnapshot([receipt],"pro",2026,11).caBancaireTtc).toBe(22560);
});
it("separates analytical and actual bank receipts within the same year", () => {
  const receipt=tx("2026-08-27",1200,"Client");
  expect(computeTreasuryVerserSnapshot([receipt],"pro",2026,7).caBancaireTtc).toBe(1200);
  expect(computeTreasuryVerserSnapshot([receipt],"pro",2026,8).caEncaisseTtc).toBe(1200);
  expect(computeTreasuryVerserSnapshot([receipt],"pro",2026,8).caBancaireTtc).toBe(0);
});
it("identifies director reimbursements and respects explicit categorisation", () => {
  const reimbursement=tx("2026-12-27",-616.37,"ILIASS KHOMSI · notes de frais décembre","Repas d'affaires");
  expect(deriveExpenseBucket(reimbursement)).toBe("NDF");
  expect(deriveExpenseBucket({...reimbursement,category:"Retraite",categoryManual:true})).toBe("Retraite");
  expect(deriveExpenseBucket(tx("2026-12-07",-160.61,"ILIASS KHOMSI · NDF - remboursement electricite","Repas d'affaires"))).toBe("NDF");
  expect(deriveExpenseBucket(tx("2026-12-27",-1000,"ILIASS KHOMSI · BNC","Retraite"))).toBe("BNC");
});
it("excludes only evidenced matching pairs, not ordinary same-day same-amount purchases", () => {
  const base={date:"2026-01-06",amount:-99.82,label:"Direct Assurance",scope:"personal" as const};
  const extra={...base,id:"4731c5d7-1e9c-4e1e-824b-5b39d5e5237e"}, kept={...base,id:"19677f72-d441-416b-a51f-4d9e7411d45f"};
  const legitimate={...base,id:"independent"};
  expect(excludeConfirmedPersonalDuplicates([extra,kept,legitimate])).toEqual([kept,legitimate]);
  expect(excludeConfirmedPersonalDuplicates([extra])).toEqual([extra]);
  expect(excludeConfirmedPersonalDuplicates([extra,{...kept,amount:-33}])).toHaveLength(2);
  expect(excludeConfirmedPersonalDuplicates([{...extra,scope:"pro"},kept])).toHaveLength(2);
});
it("offsets the identified airfare reimbursement once without inflating general income", () => {
  const refund: BankinPiloteRow={sourceRow:2,identity:"89e99076b66e7a38ab3f052c584f0ca0836632de518b25b7c8de1a5b33432983",date:"2026-06-06",amount:1327,parentCategory:"Entrées d'argent",subCategory:"Virements internes",hidden:false};
  const expense: BankinPiloteRow={sourceRow:3,date:"2026-06-03",amount:-1800,parentCategory:"Voyage Turquie",subCategory:"Vol",hidden:false};
  const internal={...refund,sourceRow:4,identity:"b2ca273a29a176a50c9c9258fe801a681e56cce529e5641e85382d0e77b4b1c0"};
  const snapshot=buildBankinPiloteSnapshot([expense,refund,internal,{...refund,sourceRow:5}],"audit", "test");
  const month=snapshot.months[0]!;
  expect(filterPiloteExpenses(month,"travel").expenses).toBe(473);
  expect(filterPiloteIncome(month).income).toBe(0);
  expect(buildPiloteTravel(snapshot.months).total).toBe(473);
  expect(cumulativePiloteDays(buildPiloteDaily(snapshot)!["2026-06"]!,["travel"]).at(-1)?.expenses).toBe(473);
  expect(refund.subCategory).toBe("Virements internes");
});
it("does not present legacy BNC and tax outflows as recurring IS costs or an available balance", () => {
  const result=mobileCashForecast({transactions:[tx("2026-10-03",-1000,"BNC","BNC"),tx("2026-11-03",-200,"Hiway","Compta & admin."),tx("2026-12-03",-500,"Urssaf","Impôt")],
    invoices:[],days:["2027-01-05"],rates:[],tjm:940,balance:135617.16,now:new Date(2027,0,1)});
  expect(result.expectedReceiptsTtcEur).toBe(1128);
  expect(result.projectedBalanceEur).toBeNull();
  expect(result.basis).toContain("IS");
});

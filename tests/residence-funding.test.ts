import { describe, expect, it } from "vitest";
import { buildResidenceFunding, calculateResidenceFunding } from "@/lib/residence-funding";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import type { HiwayInvoice } from "@/lib/gmail/hiway-invoice-parser";

const years = [2023, 2024, 2025].map(year => ({year,csg97Eur:1000,csg172Eur:2000,differenceEur:1000}));
const fixture = {cashEur:12000,csgReserveEur:9000,vatReserveEur:1000,outstandingHtEur:5000,outstandingCount:2,recourseYears:years,asOf:"2026-12-30"};
describe("résidence principale – scénarios de financement",()=>{
 it("sépare le cash actuel, les factures nettes de TVA et le recours 2023–2025",()=>{
  expect(calculateResidenceFunding({...fixture,recourseYears:[...years,{year:2022,csg97Eur:1,csg172Eur:0,differenceEur:-1},{year:2026,csg97Eur:100,csg172Eur:900,differenceEur:800}]})).toMatchObject({
   transferableNowEur:2000,outstandingTtcEur:6000,outstandingVatEur:1000,extraAfterInvoicesEur:5000,transferableAfterInvoicesEur:7000,potentialReleaseEur:3000,extraAfterRecourseEur:3000,transferableWithRecourseEur:10000,recourseYears:years
  });
 });
 it("absorbe d'abord le déficit de couverture avant de dégager un apport",()=>{
  expect(calculateResidenceFunding({...fixture,cashEur:4000})).toMatchObject({transferableNowEur:0,transferableAfterInvoicesEur:0,extraAfterInvoicesEur:0,potentialReleaseEur:3000,extraAfterRecourseEur:2000,transferableWithRecourseEur:2000});
 });
 it("ne libère pas plus que la provision, et laisse un recours incomplet inconnu",()=>{
  expect(calculateResidenceFunding({...fixture,csgReserveEur:1000})).toMatchObject({potentialReleaseEur:1000,extraAfterRecourseEur:1000});
  expect(calculateResidenceFunding({...fixture,recourseYears:years.slice(0,2)})).toMatchObject({potentialReleaseEur:null,extraAfterRecourseEur:null,transferableWithRecourseEur:null});
 });
 const row=(id:string,date:string,amount:number):DashboardTx=>({id,date,amount,category:"Chiffre d’affaires",label:"CA",company:"Qonto",scope:"pro"});
 const inv=(id:string,date:string,amountEur:number):HiwayInvoice=>({id,date,amountEur,amountKind:"HT",subject:`Facture ${id}`,client:"Fixture",billedDays:null,tjmHtEur:null});
 it("ne compte que les montants réellement non soldés, hors factures futures",()=>{
  const ledger=[row("old","2023-02-01",12000),row("old2","2024-02-01",12000),row("old3","2025-02-01",12000),row("partial","2026-12-10",600)];
  const invoices=[inv("F1001","2026-12-01",1000),inv("F1002","2026-12-28",3000),inv("F1003","2027-01-03",5000)];
  expect(buildResidenceFunding(ledger,invoices,12000,fixture.asOf)).toMatchObject({outstandingCount:2,outstandingHtEur:3500,outstandingTtcEur:4200,outstandingVatEur:700,extraAfterInvoicesEur:3500});
 });
 it("exclut la facturation historique 2022 du rapprochement 17,2 %",()=>{
  const ledger=[row("2023-paid","2023-02-01",12000),row("old2","2024-02-01",12000),row("old3","2025-02-01",12000)];
  const invoices=[inv("F1002","2022-10-01",14820),inv("F1003","2023-01-01",10000),inv("F1049","2026-11-30",18800),inv("F1050","2026-12-28",20210)];
  const result=buildResidenceFunding(ledger,invoices,120000,fixture.asOf);
  expect(result).toMatchObject({outstandingCount:2,outstandingHtEur:39010,outstandingTtcEur:46812,outstandingVatEur:7802});
  expect(result?.outstandingInvoices?.map(x=>x.reference)).toEqual(["F1049","F1050"]);
 });
 it("ne remplace pas une facture inconnue ou un historique absent par zéro",()=>{
  expect(buildResidenceFunding([],[],12000,fixture.asOf)).toBeNull();
  expect(buildResidenceFunding([row("1","2026-12-01",1200)],null,12000,fixture.asOf)).toBeNull();
  expect(buildResidenceFunding([row("1","2026-12-01",1200)],[{...inv("F1001","2026-12-02",100),amountKind:"inconnu"}],12000,fixture.asOf)).toBeNull();
 });
});

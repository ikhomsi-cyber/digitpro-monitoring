import type { BankinPiloteRow } from "../pilote";

const norm = (value: string) => value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/\s+/g," ").replace(/\.$/,"");
const cents = (row: BankinPiloteRow) => Math.round(row.amount*100);
const day = (date:string) => Date.parse(date+"T00:00:00Z")/86400000;
type Rule = {identity:string;date:string;amount:number;merchant:RegExp;category:string;parent:string;previousRow:number;currentRow:number;previousDate:string;days:number};
const auto="Auto & Transports";
/** Source anchors reconciled with the complete export of 5 Dec and the
 * December export through 27 Dec. An anchor plus the sole second occurrence
 * in the same narrow date/merchant/category window is required. No financial
 * source row is deleted. Distinct or ambiguous candidates remain counted. */
export const budgetExpenseRules: readonly Rule[] = [
 {identity:"372edaa4e6876512e1c37caea03d28aaff73feacb705b6ca22b4a2a807738b7a",date:"2026-11-16",amount:-5001,merchant:/\brelais la vaudoi\b/,parent:auto,category:"Carburant",previousRow:13351,currentRow:15186,previousDate:"2026-11-14",days:3},
 {identity:"4840c9e797d64f8c5446e84fbff5ae6ed00c0fdcfebe9a602168614070fd7298",date:"2026-12-07",amount:-3005,merchant:/\brelais la vaudoi\b/,parent:auto,category:"Carburant",previousRow:15302,currentRow:15317,previousDate:"2026-12-05",days:3},
 {identity:"e8c64c43460549d78d8fd9afcd32f7e0c0c1dcc641852073a5fe7ca0602cb4fd",date:"2026-11-23",amount:-3672,merchant:/\bidfm\b.*\bmandate\b/,parent:auto,category:"Transports en commun",previousRow:15207,currentRow:15221,previousDate:"2026-11-23",days:3},
 {identity:"54e06173983870c7f57a5b5870c2608c60171206921b0c0e70fd43c910328ae3",date:"2026-12-07",amount:-12900,merchant:/\bd wash aerov\b/,parent:auto,category:"Entretien véhicule",previousRow:15301,currentRow:15318,previousDate:"2026-12-05",days:3},
];

export function reconcileBudgetExpenses(rows:readonly BankinPiloteRow[]) {
 const exclusions:BankinPiloteRow[]=[];
 const ambiguous:{month:string;amount:number}[]=[];
 for (const rule of budgetExpenseRules) {
  const match=(row:BankinPiloteRow,parent:string,category:string)=>norm(row.parentCategory)===norm(parent)&&norm(row.subCategory)===norm(category);
  const candidates=rows.filter(row=>cents(row)===rule.amount&&row.date.slice(0,7)===rule.date.slice(0,7)&&Math.abs(day(row.date)-day(rule.date))<=rule.days&&match(row,rule.parent,rule.category));
  if(candidates.length<2)continue;
  // These source occurrences have also been confirmed in the live Budget
  // reconciliation view. Prefer the pinned booked row from the authentic
  // export (stable identity), then its exact observed source position.
  // Never apply merely because nearby expenses share an amount.
  const current=candidates.filter(row=>row.date===rule.date&&
    (row.identity===rule.identity || (row.sourceRow===rule.currentRow&&!!row.identity)));
  const old=candidates.filter(row=>row.date===rule.previousDate&&row.sourceRow===rule.previousRow&&!!row.identity&&row!==current[0]);
  if(candidates.length===2&&current.length===1&&old.length===1&&old[0].identity!==current[0].identity){
   exclusions.push(old[0]);continue;
  }
  // An import that reindexes the source can still identify the authentic
  // booked record and an exact merchant match, otherwise flag for review.
  const anchors=candidates.filter(row=>row.identity===rule.identity&&row.date===rule.date);
  const variants=candidates.filter(row=>row!==anchors[0]&&row.date===rule.previousDate&&!!row.identity&&row.identity!==anchors[0]?.identity&&rule.merchant.test(norm(row.label??"")));
  if(candidates.length===2&&anchors.length===1&&variants.length===1){exclusions.push(variants[0]);continue;}
  ambiguous.push({month:rule.date.slice(0,7),amount:-rule.amount/100});
 }
 // A funding debit and two later investment outflows have the same total.
 // These are not established duplicate bank operations. Make the uncertainty
 // visible instead of deleting a genuine transfer or classifying it as spend.
 const funding=rows.find(r=>r.sourceRow===13343&&r.date==="2026-11-11"&&cents(r)===-20041&&norm(r.parentCategory)==="banque"&&norm(r.subCategory)==="epargne");
 const legs=rows.filter(r=>r.date==="2026-11-19"&&norm(r.parentCategory)==="divers"&&norm(r.subCategory)==="a categoriser"&&
   ((r.sourceRow===15196&&cents(r)===-7666)||(r.sourceRow===15197&&cents(r)===-12375)));
 if(funding&&legs.length===2)ambiguous.push({month:"2026-11",amount:200.41});
 return {exclusions,ambiguous};
}

/** The one 15-euro station payment is classified as upkeep in the source,
 * not fuel. Scope this source-backed override to the exact original identity. */
export function correctedTransportSubcategory(row:BankinPiloteRow):string|null {
 return (row.identity==="29a6700c8ca0b9d18f3210530c0b209aefa0e23ad126482c2e296d8f31be82d4"||row.sourceRow===40&&!!row.identity)&&row.date==="2026-09-28"&&cents(row)===-1500&&norm(row.parentCategory)===norm(auto)&&["carburant","entretien vehicule"].includes(norm(row.subCategory))?"Entretien véhicule":null;
}

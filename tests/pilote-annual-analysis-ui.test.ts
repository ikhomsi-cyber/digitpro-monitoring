import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect,it,vi } from "vitest";
import { PiloteAnnualAnalysis } from "@/components/dashboard/PiloteAnnualAnalysis";
import { DashboardDummyDataProvider } from "@/components/dashboard/DashboardDisplayFormatContext";
import { buildPiloteMonths } from "@/lib/pilote";

vi.stubGlobal("React",React);
const months=buildPiloteMonths([{sourceRow:1,date:"2026-04-04",amount:-987.65,parentCategory:"Logement",subCategory:"Loyer",hidden:false}]);
const audit=[{month:"2026-04",correctedIkCount:1,correctedIkEur:123.45,correctedNdfCount:0,correctedNdfEur:0,ambiguousGroups:0}];
it("renders an accessible comparison, monthly balance and the bankin audit without claiming Qonto verification",()=>{
 const html=renderToStaticMarkup(React.createElement(PiloteAnnualAnalysis,{months,year:"2026",expanded:true,reimbursementAudit:audit}));
 expect(html).toContain("Ton budget, en clair");
 expect(html).toContain("Reste essentiel à charge");
 expect(html).toContain("Comparer les dépenses par poste");
 expect(html).toContain("Contrôle des remboursements");
 expect(html).toContain("ne vaut pas rapprochement direct avec Qonto");
 expect(html).toContain("Reste à charge mois par mois");
});
it("keeps all real financial numbers and audit data out of the masked preview",()=>{
 const html=renderToStaticMarkup(React.createElement(DashboardDummyDataProvider,{active:true,children:React.createElement(PiloteAnnualAnalysis,{months,year:"2026",expanded:true,reimbursementAudit:audit})}));
 expect(html).toContain("Masquée");
 expect(html).not.toContain("987");
 expect(html).not.toContain("123");
 expect(html).not.toContain("Contrôle des remboursements");
});

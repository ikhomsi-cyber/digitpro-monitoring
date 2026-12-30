import type { BankinPiloteSnapshot, PiloteMonth } from "@/lib/pilote";
import type { PiloteDaily } from "./pilote-daily";
import type { PiloteComparisonAtDate } from "./pilote-comparison";
import type { PiloteReimbursementAudit } from "./pilote-reimbursement-audit";
export class PiloteAccessError extends Error {}
const REVALIDATE_AFTER_MS = 60_000;
export type PiloteLoadMode = boolean | "if-stale";
export type PiloteDashboardData={snapshot:BankinPiloteSnapshot|null;daily:PiloteDaily|null;asOfMonths?:PiloteMonth[]|null;asOf?:string;comparisonAtDate?:PiloteComparisonAtDate|null;reimbursementAudit?:PiloteReimbursementAudit|null};
/** One loader per mounted dashboard. No storage, shared module cache, or cross-user response cache. */
export function createPiloteLoader(fetcher:typeof fetch=fetch){
 let request:Promise<PiloteDashboardData>|null=null;
 let loadedAt=0, inFlight=false, accessDenied=false;
 return (refresh: PiloteLoadMode=false)=>{
  if(!request||(!accessDenied&&(refresh===true||(refresh==="if-stale"&&!inFlight&&Date.now()-loadedAt>=REVALIDATE_AFTER_MS)))){
   inFlight=true;
   const pending=fetcher("/api/dashboard/pilote",{cache:"no-store"}).then(async response=>{
    if(!response.ok){const ErrorType=response.status===401||response.status===403?PiloteAccessError:Error;throw new ErrorType("Le bilan Bankin est indisponible. Réessayez après l’import.");}
    return await response.json() as PiloteDashboardData;
   });
   request=pending;
   void pending.then(
    ()=>{if(request===pending){loadedAt=Date.now();inFlight=false;}},
    error=>{if(request===pending){inFlight=false;accessDenied=error instanceof PiloteAccessError;if(!accessDenied)request=null;}}
   );
  }
  return request;
 };
}

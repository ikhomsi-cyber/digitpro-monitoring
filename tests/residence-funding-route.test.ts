import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only",()=>({}));
const mocks=vi.hoisted(()=>({user:vi.fn(),mode:vi.fn(),ledger:vi.fn(),invoices:vi.fn(),cash:vi.fn()}));
vi.mock("next/headers",()=>({cookies:async()=>({})}));
vi.mock("@/lib/supabase/config",()=>({getSupabaseRuntimeMode:()=>"SUPABASE"}));
vi.mock("@/lib/dashboard-demo-preference",()=>({getDashboardEffectiveDataMode:mocks.mode}));
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({auth:{getUser:mocks.user}})}));
vi.mock("@/lib/supabase/fetch-all-transactions",()=>({loadUserProfessionalTransactionsFromSupabase:mocks.ledger}));
vi.mock("@/lib/gmail/hiway-invoice-store",()=>({loadStoredHiwayInvoices:mocks.invoices}));
vi.mock("@/lib/qonto/live-balance",()=>({loadQontoLiveBalanceEur:mocks.cash}));
import { GET } from "@/app/api/dashboard/invest/residence-funding/route";
beforeEach(()=>{
 vi.resetAllMocks();mocks.mode.mockReturnValue("SUPABASE");mocks.user.mockResolvedValue({data:{user:{id:"owner"}},error:null});
 mocks.ledger.mockResolvedValue({transactions:[{id:"private-id",label:"private-label",category:"Chiffre d’affaires",date:"2023-02-01",amount:12000,scope:"pro",company:"Qonto"}],errorMessage:null});
 mocks.invoices.mockResolvedValue([]);mocks.cash.mockResolvedValue(10000);
});
it("n’accède à aucune donnée privée en démo ou sans utilisateur authentifié",async()=>{
 mocks.user.mockResolvedValue({data:{user:null},error:null});expect((await GET()).status).toBe(401);expect(mocks.ledger).not.toHaveBeenCalled();
 mocks.mode.mockReturnValue("DEMO");expect((await GET()).status).toBe(403);expect(mocks.ledger).not.toHaveBeenCalled();
});
it("utilise le propriétaire authentifié et renvoie seulement des agrégats privés sans cache",async()=>{
 const response=await GET();expect(response.status).toBe(200);expect(response.headers.get("cache-control")).toContain("no-store");
 expect(mocks.ledger).toHaveBeenCalledWith(expect.anything(),"owner",expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));expect(mocks.invoices).toHaveBeenCalledWith(expect.anything(),"owner");expect(mocks.cash).toHaveBeenCalledWith("owner");
 const body=await response.text();expect(body).not.toContain("private-id");expect(body).not.toContain("private-label");expect(JSON.parse(body).cashEur).toBe(10000);
});
it("signale un historique incomplet sans divulguer le message technique",async()=>{
 mocks.ledger.mockResolvedValue({transactions:[],errorMessage:"private diagnostic"});
 const response=await GET();expect(response.status).toBe(503);expect(await response.text()).not.toContain("private diagnostic");
});

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseRuntimeMode } from "@/lib/supabase/config";
import { getDashboardEffectiveDataMode } from "@/lib/dashboard-demo-preference";
import { privateResponseHeaders } from "@/lib/security/http";
import { loadUserProfessionalTransactionsFromSupabase } from "@/lib/supabase/fetch-all-transactions";
import { loadStoredHiwayInvoices } from "@/lib/gmail/hiway-invoice-store";
import { loadQontoLiveBalanceEur } from "@/lib/qonto/live-balance";
import { buildResidenceFunding } from "@/lib/residence-funding";

export async function GET() {
  const json = (body: unknown, status = 200) => Response.json(body, {status, headers: privateResponseHeaders});
  if (getDashboardEffectiveDataMode(getSupabaseRuntimeMode(), await cookies()) === "DEMO") return json({error: "Projection indisponible en mode démo."}, 403);
  const client = await createSupabaseServerClient();
  if (!client) return json({error: "Connexion requise."}, 401);
  const {data: {user}, error} = await client.auth.getUser();
  if (error || !user) return json({error: "Connexion requise."}, 401);
  const asOf = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Paris"}).format(new Date());
  try {
    const [ledger, invoices, cash] = await Promise.all([
      loadUserProfessionalTransactionsFromSupabase(client, user.id, asOf),
      loadStoredHiwayInvoices(client, user.id),
      loadQontoLiveBalanceEur(user.id)
    ]);
    if (ledger.errorMessage) return json({error: "Historique professionnel incomplet."}, 503);
    return json(buildResidenceFunding(ledger.transactions, invoices, cash, asOf));
  } catch {
    return json({error: "Projection de trésorerie indisponible."}, 503);
  }
}

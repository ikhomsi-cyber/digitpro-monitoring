import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadStoredHiwayInvoices } from "@/lib/gmail/hiway-invoice-store";
import { privateResponseHeaders } from "@/lib/security/http";
import { isDashboardDemoPreferenceActive } from "@/lib/dashboard-demo-preference";
import { isDashboardDummyDataActive } from "@/lib/dashboard-dummy-data-preference";
import { HIWAY_ARCHIVE_START_YEAR } from "@/lib/hiway-workspace-view";
import { loadUserProfessionalTransactionsFromSupabase, loadUserTaggedBusinessAdvancesFromSupabase } from "@/lib/supabase/fetch-all-transactions";
import { buildHiwayDigitProWorkspace, parisCalendarDate } from "@/lib/hiway-digitpro-live";
import type { HiwayWorkspacePayload } from "@/lib/hiway-workspace-data";

export const dynamic = "force-dynamic";
const respond = (body: HiwayWorkspacePayload | { error: string }, status = 200) =>
  Response.json(body, { status, headers: privateResponseHeaders });
const unavailable = "Les données DigitPro sont momentanément indisponibles.";

export async function GET(request: Request) {
  const now = new Date();
  const through = parisCalendarDate(now);
  const currentYear = Number(through.slice(0, 4));
  const requestedYear = new URL(request.url).searchParams.get("year") ?? String(currentYear);
  const year = Number(requestedYear);
  if (!/^20\d{2}$/.test(requestedYear) || year < HIWAY_ARCHIVE_START_YEAR || year > currentYear) {
    return respond({ error: "Exercice invalide." }, 400);
  }
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return respond({ error: "Authentification indisponible." }, 503);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return respond({ error: "Connexion requise." }, 401);
    const settings = await cookies();
    if (isDashboardDemoPreferenceActive(settings) || isDashboardDummyDataActive(settings) ||
        process.env.VERCEL_ENV === "preview") {
      return respond({ status: "disconnected", year, coverage: "Affichage des données réelles désactivé." });
    }

    // Always use the logged-in user client and existing RLS; no service-role API,
    // external fetch, cookie replay, import or writes to accounting records.
    const ledgerEnd = year === currentYear ? through : `${year}-12-31`;
    const [ledger, invoices, advances] = await Promise.all([
      loadUserProfessionalTransactionsFromSupabase(supabase, user.id, ledgerEnd),
      loadStoredHiwayInvoices(supabase, user.id).catch(() => null),
      loadUserTaggedBusinessAdvancesFromSupabase(supabase, user.id, `${year}-01-01`, ledgerEnd)
    ]);
    if (ledger.errorMessage && invoices == null && advances == null) return respond({ error: unavailable }, 503);
    return respond(buildHiwayDigitProWorkspace({
      year, now, transactions: ledger.errorMessage ? null : ledger.transactions, invoices, advances
    }));
  } catch {
    return respond({ error: unavailable }, 503);
  }
}

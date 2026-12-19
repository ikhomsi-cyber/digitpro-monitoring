import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadStoredHiwayInvoices } from "@/lib/gmail/hiway-invoice-store";
import { privateResponseHeaders } from "@/lib/security/http";
import type { HiwayWorkspacePayload } from "@/lib/hiway-workspace-data";

export const dynamic = "force-dynamic";
const respond = (body: HiwayWorkspacePayload | { error: string }, status = 200) =>
  Response.json(body, { status, headers: privateResponseHeaders });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parisYear = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(new Date());
  const requestedYear = url.searchParams.get("year") ?? parisYear;
  if (!/^20\d{2}$/.test(requestedYear)) return respond({ error: "Exercice invalide." }, 400);
  const year = Number(requestedYear);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return respond({ error: "Authentification indisponible." }, 503);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return respond({ error: "Connexion requise." }, 401);

  // The invoice cache comes from Hiway emails previously imported by this user.
  // Never synthesize portal totals, status, or invoice payment matching from it.
  try {
    const invoices = (await loadStoredHiwayInvoices(supabase, user.id))
      .filter(({ date }) => date.slice(0, 4) === requestedYear);
    if (!invoices.length) return respond({ status: "disconnected", viewerKey: user.id, year });
    return respond({
      status: "ready", source: "hiway-email-cache", viewerKey: user.id, year,
      coverage: "Factures retrouvées dans les e-mails Hiway importés dans DigitPro. Exhaustivité et statut de paiement non vérifiés auprès du portail.",
      modules: { factures: {
        columns: [
          { key: "facture", label: "Facture" },
          { key: "client", label: "Client" },
          { key: "date", label: "Date d’envoi" },
          { key: "echeance", label: "Échéance" },
          { key: "valeur", label: "Montant (€)" },
          { key: "nature", label: "Type de montant" }
        ],
        rows: invoices.slice(0, 1000).map((invoice) => ({
          facture: invoice.subject.slice(0, 500), client: invoice.client?.slice(0, 500) ?? null,
          date: invoice.date, echeance: invoice.dueDate ?? null, valeur: invoice.amountEur,
          nature: invoice.amountKind === "inconnu" ? null : invoice.amountKind
        }))
      } }
    });
  } catch {
    // The source is not authenticated portal access or proof of zero invoices.
    return respond({ status: "disconnected", viewerKey: user.id, year, coverage: "Le cache des factures Hiway est indisponible." });
  }
}

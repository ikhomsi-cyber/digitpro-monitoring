import { computeLatestQontoBalanceEur } from "@/lib/bank";
import { computeDashboardHeroStats } from "@/lib/dashboard-hero-stats";
import { withOutstandingInvoiceCsg } from "@/lib/dashboard-invoice-stats";
import { countsTowardDashboardExpenseTotal, type DashboardTx } from "@/lib/dashboard-metrics";
import { deriveExpenseBucket } from "@/lib/derived-expense-bucket";
import { IK_CATEGORY_LABEL } from "@/lib/expense-category-map";
import { hiwayInvoiceReference, uniqueHiwayInvoices, type HiwayInvoice } from "@/lib/gmail/hiway-invoice-parser";
import { HIWAY_MODULE_MAX_ROWS, type HiwayWorkspacePayload } from "@/lib/hiway-workspace-data";
import { hiwayInvoiceHtEur } from "@/lib/hiway-invoice-aggregate";
import { isNdfDigitProTx } from "@/lib/ndf-digitpro";
import { isRevenueCategory } from "@/lib/revenue-category";

type Modules = NonNullable<HiwayWorkspacePayload["modules"]>;
type Table = NonNullable<Modules["transactions"]>;
type TableRow = Table["rows"][number];
type Timeline = NonNullable<HiwayWorkspacePayload["timeline"]>;
type Recap = NonNullable<HiwayWorkspacePayload["recap"]>;

export function parisCalendarDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}
const round = (value: number) => Math.round(value * 100) / 100;
const display = (value: string | null | undefined) => value?.trim().slice(0, 500) || null;
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const byNewest = (a: DashboardTx, b: DashboardTx) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

function table(columns: [string, string][], rows: TableRow[], coverage: string): Table {
  return {
    columns: columns.map(([key, label]) => ({ key, label })),
    rows: rows.slice(0, HIWAY_MODULE_MAX_ROWS),
    coverage: rows.length > HIWAY_MODULE_MAX_ROWS
      ? coverage + ` Affichage limité aux ${HIWAY_MODULE_MAX_ROWS} premières lignes sur ${rows.length}.`
      : coverage
  };
}
const TX_COLS: [string, string][] = [["date", "Date"], ["libelle", "Libellé"], ["categorie", "Catégorie"], ["montant", "Montant (€)"]];
function isBnc(tx: DashboardTx) {
  return tx.amount < 0 && /\bbnc\b/.test(fold(tx.label));
}
function isNdfDebit(tx: DashboardTx, bucket: string) {
  return tx.amount < 0 && (bucket === "NDF" || /\bndf\b|note[s]? de frais/.test(fold(tx.category + " " + tx.label)));
}
function txRow(tx: DashboardTx): TableRow & { date: string } {
  return {
    date: tx.date, libelle: display(tx.label),
    categorie: display(tx.amount < 0 ? deriveExpenseBucket(tx) : tx.category),
    montant: round(tx.amount)
  };
}
function recordedCategory(tx: DashboardTx) {
  return !["", "autres", "autre", "qonto", "non categorise", "a categoriser", "uncategorized", "unknown"].includes(fold(tx.category));
}
function invoiceValue(invoice: HiwayInvoice): number | null {
  // Unknown amount basis is retained in the table, not silently turned into HT.
  if (invoice.amountKind !== "HT" && invoice.amountKind !== "TTC") return null;
  if (invoice.amountEur == null || !Number.isFinite(invoice.amountEur)) return null;
  return invoice.amountEur < 0
    ? round(invoice.amountKind === "TTC" ? invoice.amountEur / 1.2 : invoice.amountEur)
    : hiwayInvoiceHtEur(invoice);
}

export function buildHiwayDigitProWorkspace(input: {
  year: number; now: Date; transactions: DashboardTx[] | null; invoices: HiwayInvoice[] | null;
  advances?: DashboardTx[] | null;
}): HiwayWorkspacePayload {
  const { year, now } = input;
  const today = parisCalendarDate(now);
  const currentYear = Number(today.slice(0, 4));
  const until = year === currentYear ? today : `${year}-12-31`;
  const start = `${year}-01-01`;
  const allPro = (input.transactions ?? []).filter(tx => tx.scope === "pro" && tx.date <= until && Number.isFinite(tx.amount));
  const txs = allPro.filter(tx => tx.date >= start).sort(byNewest);
  const fullInvoices = uniqueHiwayInvoices(input.invoices ?? []).filter(inv => inv.date <= until);
  const invoices = fullInvoices.filter(inv => inv.date >= start).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const advances = (input.advances ?? []).filter(tx => tx.scope === "personal" && tx.categoryManual === true &&
    tx.date >= start && tx.date <= until && Number.isFinite(tx.amount) && isNdfDigitProTx(tx)).sort(byNewest);
  const timeline: Timeline = Array.from({ length: Number(until.slice(5, 7)) }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, "0")}`
  }));
  const recap: Recap = {};
  const modules: Modules = {};
  const expenseBreakdown: NonNullable<HiwayWorkspacePayload["expenseBreakdown"]> = [];
  const reserveBreakdown: NonNullable<HiwayWorkspacePayload["reserveBreakdown"]> = [];

  if (input.transactions !== null) {
    modules.transactions = table(TX_COLS, txs.map(txRow), "Mouvements professionnels enregistrés dans DigitPro, à la date bancaire. Les comptes personnels ne sont pas inclus.");
    const expenses = new Map<string, number>();
    let actualRevenue = 0, expenseTotal = 0, bncTotal = 0;
    for (const point of timeline) {
      const monthTxs = txs.filter(tx => tx.date.startsWith(point.month));
      if (!monthTxs.length) continue;
      let monthExpense = 0, monthBnc = 0, monthReceipts = 0;
      for (const tx of monthTxs) {
        if (tx.amount > 0 && isRevenueCategory(tx.category)) monthReceipts += tx.amount;
        if (isBnc(tx)) monthBnc += Math.abs(tx.amount);
        if (!countsTowardDashboardExpenseTotal(tx)) continue;
        const bucket = deriveExpenseBucket(tx);
        const value = Math.abs(tx.amount);
        monthExpense += value;
        expenses.set(bucket, (expenses.get(bucket) ?? 0) + value);
      }
      const bankBalance = computeLatestQontoBalanceEur(monthTxs);
      point.cashEur = bankBalance == null ? null : round(bankBalance);
      point.expensesEur = round(monthExpense);
      point.remunerationEur = round(monthBnc);
      actualRevenue += monthReceipts;
      expenseTotal += monthExpense;
      bncTotal += monthBnc;
    }
    const balance = computeLatestQontoBalanceEur(allPro);
    if (balance != null) recap.cashEur = round(balance);
    if (txs.length) {
      recap.collectionReceivedEur = round(actualRevenue);
      recap.expensesEur = round(expenseTotal);
      recap.remunerationEur = round(bncTotal);
      recap.categorizedCount = txs.filter(recordedCategory).length;
      recap.categorizedManualCount = txs.filter(tx => tx.categoryManual === true && recordedCategory(tx)).length;
    }
    for (const [label, amountEur] of [...expenses].sort((a, b) => b[1] - a[1])) {
      expenseBreakdown.push({ label, amountEur: round(amountEur) });
    }
    const mileage = txs.filter(tx => tx.amount < 0 && (deriveExpenseBucket(tx) === IK_CATEGORY_LABEL || fold(tx.category) === fold(IK_CATEGORY_LABEL)));
    modules["indemnites-kilometriques"] = table(TX_COLS, mileage.map(txRow), "Remboursements IK identifiés dans les débits DigitPro. Les trajets et récapitulatifs Hiway ne sont pas inclus.");
  }
  if (input.transactions !== null || input.advances != null) {
    const reimbursementRows = txs.filter(tx => isNdfDebit(tx, deriveExpenseBucket(tx)))
      .map(tx => ({ ...txRow(tx), nature: "Débit pro identifié NDF" }));
    const advanceRows = advances.map(tx => ({ ...txRow(tx), nature: "Avance perso explicitement classée NDF" }));
    modules["notes-de-frais"] = table([...TX_COLS, ["nature", "Nature"]],
      [...reimbursementRows, ...advanceRows].sort((a, b) => String(b.date).localeCompare(String(a.date))),
      "Débits pro NDF et avances personnelles explicitement classées NDF DigitPro, séparés. Statut de remboursement et justificatifs non rapprochés." +
      (input.advances === null ? " Source des avances indisponible." : "") +
      (input.transactions === null ? " Source des débits pro indisponible." : ""));
  }
  if (input.invoices !== null) {
    const byMonth = new Map<string, number>();
    for (const inv of invoices) {
      const value = invoiceValue(inv);
      if (value == null) continue;
      const month = inv.date.slice(0, 7);
      byMonth.set(month, (byMonth.get(month) ?? 0) + value);
    }
    for (const point of timeline) {
      const value = byMonth.get(point.month);
      if (value != null) point.revenueEur = round(value);
    }
    if (byMonth.size) recap.revenueHtEur = round([...byMonth.values()].reduce((a, b) => a + b, 0));
    if (year === currentYear && byMonth.has(today.slice(0, 7))) recap.currentMonthRevenueHtEur = round(byMonth.get(today.slice(0, 7))!);
    modules.factures = table(
      [["reference", "N°"], ["libelle", "Facture"], ["client", "Client"], ["date", "Date d’envoi"], ["echeance", "Échéance"], ["montant", "Montant (€)"], ["nature", "HT / TTC"]],
      invoices.map(inv => ({
        reference: hiwayInvoiceReference(inv.subject), libelle: display(inv.subject), client: display(inv.client),
        date: inv.date, echeance: inv.dueDate ?? null, montant: inv.amountEur,
        nature: inv.amountKind === "inconnu" ? null : inv.amountKind
      })),
      "Factures synchronisées dans DigitPro. Le montant HT du graphique exclut les lignes dont la base HT/TTC est inconnue. Paiement et exhaustivité non certifiés.");
    const clients = new Map<string, { client: string; nombre: number; total: number | null }>();
    for (const inv of invoices) {
      const name = display(inv.client);
      if (!name) continue;
      const key = fold(name), amount = invoiceValue(inv);
      const current = clients.get(key) ?? { client: name, nombre: 0, total: null };
      current.nombre += 1;
      if (amount != null) current.total = round((current.total ?? 0) + amount);
      clients.set(key, current);
    }
    modules.clients = table([["client", "Client"], ["nombre", "Pièces"], ["total", "HT connu (€)"]],
      [...clients.values()].sort((a, b) => a.client.localeCompare(b.client, "fr")), "Clients figurant sur les pièces de facturation stockées dans DigitPro ; ce n’est pas l’annuaire Hiway.");
  }

  // Fiscal reserves use the same current DigitPro 17.2% scenario as the main dashboard,
  // not a balance certified by Hiway. Don't guess a historical remainder or a net salary.
  if (year === currentYear && allPro.length && input.invoices !== null) {
    const analyticsNow = new Date(`${today}T12:00:00Z`);
    const fiscal = withOutstandingInvoiceCsg(computeDashboardHeroStats(allPro, analyticsNow), fullInvoices, allPro, analyticsNow);
    recap.obligationsEur = round(fiscal.csgComparaison172Eur + fiscal.detteTvaDepuisDebutEur);
    reserveBreakdown.push(
      { label: "TVA · estimation DigitPro", amountEur: fiscal.detteTvaDepuisDebutEur },
      { label: "CSG à 17,2 % · estimation DigitPro", amountEur: fiscal.csgComparaison172Eur }
    );
    if (recap.cashEur != null) {
      recap.securedEur = round(Math.min(Math.max(0, recap.cashEur), recap.obligationsEur));
      recap.securityRatePct = recap.obligationsEur === 0 ? 100 : round(recap.securedEur / recap.obligationsEur * 100);
      recap.remainingSpendEur = round(recap.cashEur - recap.obligationsEur);
    }
    modules.pilotage = table([["libelle", "Indicateur"], ["montant", "Montant (€)"]],
      reserveBreakdown.map(item => ({ libelle: item.label, montant: item.amountEur })),
      "Provisions calculées dans DigitPro, et non échéances officielles Hiway. Le solde après provisions n’est pas un montant à se verser.");
  }
  const meaningful = txs.length > 0 || invoices.length > 0 || advances.length > 0 || recap.cashEur != null;
  return {
    status: meaningful ? "ready" : "disconnected", source: "digitpro", year, updatedAt: now.toISOString(),
    ...(year === currentYear ? { month: today.slice(0, 7) } : {}),
    coverage: "Données enregistrées dans DigitPro. CA facturé HT et encaissements bancaires TTC sont distincts. Le solde est le dernier enregistré, et les réserves sont des estimations (TVA + CSG à 17,2 %)." +
      (input.transactions === null ? " Source des transactions indisponible." : "") +
      (input.invoices === null ? " Source des factures indisponible." : ""),
    recap, modules, timeline, expenseBreakdown, reserveBreakdown
  };
}

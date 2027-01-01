import "server-only";

import { categorizeKnownPersonalTransfer } from "@/lib/bankin/categorize";
import { excludeConfirmedPersonalDuplicates } from "./confirmed-personal-duplicates";
import { mapExpenseCategoryLabel } from "@/lib/expense-category-map";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import { createSupabaseServerClient } from "./server";

type SupabaseServerClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

const DASHBOARD_TX_PAGE_SIZE = 1000;
const DASHBOARD_TX_MAX_ROWS = 125_000;
const DASHBOARD_TX_FETCH_CONCURRENCY = 4;
/** Fenêtre chargée au premier paint (mois civils glissants, inclus le mois courant). */
export const DASHBOARD_TX_INITIAL_MONTHS = 24;

const DASHBOARD_TRANSACTION_SELECT =
  "id,date,label,category,category_manual,amount,balance,company,bank_name,scope,import_sessions(format)";

export type SupabaseTxRow = {
  id: string;
  date: string;
  label: string | null;
  category: string | null;
  amount: number | string;
  balance?: number | string | null;
  company: string | null;
  bank_name?: string | null;
  import_sessions?: { format?: string | null } | null;
  scope?: "pro" | "personal" | null;
  category_manual?: boolean | null;
};

async function fetchDashboardTransactionPage(
  client: SupabaseServerClient,
  selectColumns: string,
  pageIndex: number,
  sinceIso?: string
): Promise<{ rows: SupabaseTxRow[]; errorMessage: string | null; complete: boolean }> {
  const from = pageIndex * DASHBOARD_TX_PAGE_SIZE;
  const to = from + DASHBOARD_TX_PAGE_SIZE - 1;
  let query = client
    .from("transactions")
    .select(selectColumns)
    .order("date", { ascending: false })
    .order("id", { ascending: false });
  if (sinceIso) {
    query = query.gte("date", sinceIso);
  }
  const { data, error } = await query.range(from, to);
  if (error) {
    return { rows: [], errorMessage: error.message, complete: true };
  }
  const chunk = (data ?? []) as unknown as SupabaseTxRow[];
  return {
    rows: chunk,
    errorMessage: null,
    complete: chunk.length < DASHBOARD_TX_PAGE_SIZE
  };
}

async function fetchAllDashboardTransactionRows(
  client: SupabaseServerClient,
  selectColumns: string,
  sinceIso?: string
): Promise<{ rows: SupabaseTxRow[]; errorMessage: string | null }> {
  const firstPage = await fetchDashboardTransactionPage(client, selectColumns, 0, sinceIso);
  if (firstPage.errorMessage) {
    return { rows: firstPage.rows, errorMessage: firstPage.errorMessage };
  }

  const rows = [...firstPage.rows];
  if (firstPage.complete || rows.length >= DASHBOARD_TX_MAX_ROWS) {
    return { rows, errorMessage: null };
  }

  let nextPageIndex = 1;
  while (rows.length < DASHBOARD_TX_MAX_ROWS) {
    const pageIndices = Array.from(
      { length: DASHBOARD_TX_FETCH_CONCURRENCY },
      (_, offset) => nextPageIndex + offset
    );
    nextPageIndex += DASHBOARD_TX_FETCH_CONCURRENCY;

    const batch = await Promise.all(
      pageIndices.map((pageIndex) =>
        fetchDashboardTransactionPage(client, selectColumns, pageIndex, sinceIso)
      )
    );

    let reachedEnd = false;
    for (const page of batch) {
      if (page.errorMessage) {
        return { rows, errorMessage: page.errorMessage };
      }
      if (page.rows.length === 0) {
        reachedEnd = true;
        break;
      }
      rows.push(...page.rows);
      if (page.complete || rows.length >= DASHBOARD_TX_MAX_ROWS) {
        reachedEnd = true;
        break;
      }
    }
    if (reachedEnd) {
      break;
    }
  }

  return {
    rows: rows.slice(0, DASHBOARD_TX_MAX_ROWS),
    errorMessage: null
  };
}

/** Date ISO (YYYY-MM-DD) du 1er jour du mois le plus ancien inclus dans la fenêtre initiale. */
export function dashboardInitialTransactionsSinceIso(now = new Date()): string {
  const anchor = new Date(now.getFullYear(), now.getMonth(), 1);
  anchor.setMonth(anchor.getMonth() - (DASHBOARD_TX_INITIAL_MONTHS - 1));
  return anchor.toISOString().slice(0, 10);
}

export function needsDashboardFullHistorySync(
  transactions: readonly DashboardTx[],
  minDateIso: string | null | undefined
): boolean {
  if (!minDateIso || !transactions.length) return false;
  const oldestLoadedIso = transactions[transactions.length - 1]?.date;
  if (!oldestLoadedIso) return false;
  return oldestLoadedIso > minDateIso;
}

function mapRowsToDashboardTx(rawRows: SupabaseTxRow[]): DashboardTx[] {
  return excludeConfirmedPersonalDuplicates(rawRows).map((row) => {
    const label = String(row.label ?? "");
    const amount = Number(row.amount);
    const categoryManual = row.category_manual === true;
    const scope = row.scope === "personal" ? "personal" : "pro";
    const foldedLabel = label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const professionalCategory = !categoryManual && scope === "pro" && amount < 0
      ? (/\biliass khomsi\b/.test(foldedLabel) && /\bbnc\b/.test(foldedLabel) ? "BNC"
        : /\biliass khomsi\b/.test(foldedLabel) && /\b(ndf|notes? de frais)\b/.test(foldedLabel) ? "NDF"
        : /\burssaf\b/.test(foldedLabel) ? "Urssaf"
        : /\bwemind\b/.test(foldedLabel) ? "Mutuelle" : null) : null;
    return {
      id: String(row.id),
      date: String(row.date).slice(0, 10),
      label,
      category:
        professionalCategory ?? (categoryManual || scope !== "personal" ? null : categorizeKnownPersonalTransfer(label, amount)) ??
        mapExpenseCategoryLabel(String(row.category ?? "")),
      amount,
      balance: row.balance == null ? null : Number(row.balance),
      company: String(row.company ?? "").trim(),
      bankName: row.bank_name == null ? null : String(row.bank_name).trim(),
      importFormat: row.import_sessions?.format == null ? null : String(row.import_sessions.format).trim(),
      scope: row.scope === "personal" ? "personal" : "pro",
      categoryManual
    };
  });
}

/** Mobile category detail: only professional debits in the requested calendar range.
 * Keep label/manual-category fields: derived categories cannot be filtered by raw category in SQL.
 */
export async function loadUserExpensePeriodFromSupabase(
  client: SupabaseServerClient, userId: string, range: { since: string; until: string }
): Promise<{ transactions: DashboardTx[]; errorMessage: string | null }> {
  const page = async (index: number) => client.from("transactions")
    .select("id,date,label,category,category_manual,amount,company,bank_name,scope", index === 0 ? { count: "exact" } : {})
    .eq("user_id", userId).or("scope.eq.pro,scope.is.null").lt("amount", 0)
    .gte("date", range.since).lt("date", range.until)
    .order("date", { ascending: false }).order("id", { ascending: false })
    .range(index * DASHBOARD_TX_PAGE_SIZE, (index + 1) * DASHBOARD_TX_PAGE_SIZE - 1);
  const first = await page(0);
  if (first.error || first.count == null || first.count > DASHBOARD_TX_MAX_ROWS) {
    return { transactions: [], errorMessage: "Données de dépenses incomplètes." };
  }
  const rows = [...(first.data ?? [])] as unknown as SupabaseTxRow[];
  const pages = Math.ceil(first.count / DASHBOARD_TX_PAGE_SIZE);
  for (let index = 1; index < pages; index += DASHBOARD_TX_FETCH_CONCURRENCY) {
    const batch = await Promise.all(Array.from({ length: Math.min(DASHBOARD_TX_FETCH_CONCURRENCY, pages - index) }, (_, offset) => page(index + offset)));
    for (const result of batch) {
      if (result.error) return { transactions: [], errorMessage: result.error.message };
      rows.push(...(result.data ?? []) as unknown as SupabaseTxRow[]);
    }
  }
  if (rows.length !== first.count || new Set(rows.map(row => row.id)).size !== first.count) {
    return { transactions: [], errorMessage: "Données de dépenses incomplètes." };
  }
  return { transactions: mapRowsToDashboardTx(rows), errorMessage: null };
}

/**
 * Charge toutes les transactions utilisateur (pagination PostgREST).
 * Le schéma est versionné par les migrations Supabase : aucun repli vers un
 * sous-ensemble de colonnes ne masque une migration non appliquée.
 */
export async function loadAllUserTransactionsFromSupabase(
  client: SupabaseServerClient
): Promise<{ transactions: DashboardTx[]; errorMessage: string | null }> {
  const { rows, errorMessage } = await fetchAllDashboardTransactionRows(
    client,
    DASHBOARD_TRANSACTION_SELECT
  );
  return { transactions: mapRowsToDashboardTx(rows), errorMessage };
}

/**
 * Charge les transactions des N derniers mois civils (voir DASHBOARD_TX_INITIAL_MONTHS) pour le premier paint.
 */
export async function loadInitialUserTransactionsFromSupabase(
  client: SupabaseServerClient,
  now = new Date()
): Promise<{ transactions: DashboardTx[]; errorMessage: string | null; sinceIso: string }> {
  const sinceIso = dashboardInitialTransactionsSinceIso(now);
  const { rows, errorMessage } = await fetchAllDashboardTransactionRows(
    client,
    DASHBOARD_TRANSACTION_SELECT,
    sinceIso
  );
  return { transactions: mapRowsToDashboardTx(rows), errorMessage, sinceIso };
}

export async function loadRecentUserTransactionsFromSupabase(
  client: SupabaseServerClient,
  limit = 2000
): Promise<{ transactions: DashboardTx[]; errorMessage: string | null }> {
  const { data, error } = await client
    .from("transactions")
    .select(DASHBOARD_TRANSACTION_SELECT)
    .order("date", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) return { transactions: [], errorMessage: error.message };
  return {
    transactions: mapRowsToDashboardTx((data ?? []) as unknown as SupabaseTxRow[]),
    errorMessage: null
  };
}

/** Hiway workspace: read the authenticated user's professional ledger only. */
export async function loadUserProfessionalTransactionsFromSupabase(
  client: SupabaseServerClient,
  userId: string,
  through: string
): Promise<{ transactions: DashboardTx[]; errorMessage: string | null }> {
  const page = (index: number) => client.from("transactions")
    .select("id,date,label,category,category_manual,amount,balance,company,bank_name,scope", index === 0 ? { count: "exact" } : {})
    .eq("user_id", userId)
    .eq("scope", "pro")
    .lte("date", through)
    .order("date", { ascending: false }).order("id", { ascending: false })
    .range(index * DASHBOARD_TX_PAGE_SIZE, (index + 1) * DASHBOARD_TX_PAGE_SIZE - 1);
  const first = await page(0);
  if (first.error || first.count == null || first.count > DASHBOARD_TX_MAX_ROWS) {
    return { transactions: [], errorMessage: "Transactions professionnelles indisponibles." };
  }
  const rows = [...(first.data ?? [])] as unknown as SupabaseTxRow[];
  const pages = Math.ceil(first.count / DASHBOARD_TX_PAGE_SIZE);
  for (let index = 1; index < pages; index += DASHBOARD_TX_FETCH_CONCURRENCY) {
    const batch = await Promise.all(Array.from({ length: Math.min(DASHBOARD_TX_FETCH_CONCURRENCY, pages - index) }, (_, offset) => page(index + offset)));
    for (const result of batch) {
      if (result.error) return { transactions: [], errorMessage: "Transactions professionnelles indisponibles." };
      rows.push(...(result.data ?? []) as unknown as SupabaseTxRow[]);
    }
  }
  if (rows.length !== first.count || new Set(rows.map(row => row.id)).size !== first.count ||
      rows.some(row => row.scope !== "pro" || !Number.isFinite(Number(row.amount)))) {
    return { transactions: [], errorMessage: "Transactions professionnelles incomplètes." };
  }
  return { transactions: mapRowsToDashboardTx(rows), errorMessage: null };
}

/** Only personal advances expressly classified by the user as business expenses. */
export async function loadUserTaggedBusinessAdvancesFromSupabase(
  client: SupabaseServerClient, userId: string, since: string, through: string
): Promise<DashboardTx[] | null> {
  const page = (index: number) => client.from("transactions")
    .select("id,date,label,category,category_manual,amount,company,scope", index === 0 ? { count: "exact" } : {})
    .eq("user_id", userId).eq("scope", "personal").eq("category_manual", true)
    .eq("category", "NDF DigitPro").lt("amount", 0).gte("date", since).lte("date", through)
    .order("date", { ascending: false }).order("id", { ascending: false })
    .range(index * DASHBOARD_TX_PAGE_SIZE, (index + 1) * DASHBOARD_TX_PAGE_SIZE - 1);
  const first = await page(0);
  if (first.error || first.count == null || first.count > DASHBOARD_TX_MAX_ROWS) return null;
  const rows = [...(first.data ?? [])] as unknown as SupabaseTxRow[];
  const pages = Math.ceil(first.count / DASHBOARD_TX_PAGE_SIZE);
  for (let index = 1; index < pages; index += DASHBOARD_TX_FETCH_CONCURRENCY) {
    const batch = await Promise.all(Array.from({ length: Math.min(DASHBOARD_TX_FETCH_CONCURRENCY, pages - index) }, (_, offset) => page(index + offset)));
    for (const result of batch) {
      if (result.error) return null;
      rows.push(...(result.data ?? []) as unknown as SupabaseTxRow[]);
    }
  }
  if (rows.length !== first.count || new Set(rows.map(row => row.id)).size !== first.count ||
      rows.some(row => row.scope !== "personal" || row.category_manual !== true || row.category !== "NDF DigitPro" ||
        !Number.isFinite(Number(row.amount)) || Number(row.amount) >= 0)) return null;
  return mapRowsToDashboardTx(rows);
}

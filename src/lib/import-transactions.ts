import "server-only";
import { validateImport } from "@/lib/security/import-validation";
import { revalidatePath } from "next/cache";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { computeMetricsFromTransactions, trailingTwelveMonthStartDateIso, type DashboardTx } from "@/lib/dashboard-metrics";
import { transactionImportHash } from "@/lib/transaction-hash";
import { mapExpenseCategoryLabel } from "@/lib/expense-category-map";
import { isNearDuplicateCardPayment, isPowensComingStoredLabel, POWENS_COMING_SETTLED_DEDUPE_DAY_WINDOW } from "@/lib/ndf-digitpro";
type SupabaseServer = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type ImportTx = {
  date: string;
  label: string;
  category: string;
  amount: number;
  balance?: number | null;
  company: string;
  bankName?: string | null;
  scope?: "pro" | "personal";
  /** Clé optionnelle pour le content_hash (ex. id transaction import). */
  dedupeKey?: string;
};

function isMissingColumnError(error: unknown, column: string): boolean {
  if (!error || typeof error !== "object") return false;
  const postgresError = error as {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
  };
  const description =
    `${postgresError.message ?? ""} ${postgresError.details ?? ""} ${postgresError.hint ?? ""}`.toLowerCase();
  const normalizedColumn = column.toLowerCase();

  return (
    ((postgresError.code === "PGRST204" || postgresError.code === "42703") &&
      description.includes(normalizedColumn)) ||
    (description.includes("could not find") && description.includes(normalizedColumn)) ||
    (description.includes("schema cache") && description.includes(normalizedColumn))
  );
}

function dedupeImportRows(rows: ImportTx[]): {
  unique: Array<ImportTx & { content_hash: string }>;
  skippedInFile: number;
} {
  const unique: Array<ImportTx & { content_hash: string }> = [];
  const seen = new Set<string>();
  let skippedInFile = 0;

  for (const r of rows) {
    const rowCompany = (r.company ?? "").trim();
    const h = transactionImportHash({
      date: r.date,
      label: r.label,
      amount: r.amount,
      dedupeKey: r.dedupeKey
    });
    if (!h) {
      skippedInFile++;
      continue;
    }
    if (seen.has(h)) {
      skippedInFile++;
      continue;
    }
    seen.add(h);
    unique.push({
      ...r,
      company: rowCompany,
      balance: r.balance ?? null,
      content_hash: h
    });
  }

  return { unique, skippedInFile };
}

type ExistingImportRow = {
  id: string;
  categoryManual: boolean;
};

async function fetchExistingRowsByContentHashes(
  client: SupabaseServer,
  hashes: string[]
): Promise<Map<string, ExistingImportRow>> {
  const map = new Map<string, ExistingImportRow>();
  const chunkSize = 120;

  for (let i = 0; i < hashes.length; i += chunkSize) {
    const slice = hashes.slice(i, i + chunkSize);
    const { data, error } = await client
      .from("transactions")
      .select("id,content_hash,category_manual")
      .in("content_hash", slice);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    for (const row of data ?? []) {
      if (!row.content_hash || !row.id) continue;
      map.set(row.content_hash, {
        id: row.id,
        categoryManual: row.category_manual === true
      });
    }
  }
  return map;
}

function shiftIsoDate(iso: string, dayDelta: number): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + dayDelta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type StoredTxRow = {
  id: string;
  date: string;
  label: string;
  amount: number;
  categoryManual: boolean;
  content_hash: string | null;
};

async function fetchStoredTransactionsBetween(
  client: SupabaseServer,
  minDate: string,
  maxDate: string
): Promise<StoredTxRow[]> {
  const { data, error } = await client
    .from("transactions")
    .select("id,date,label,amount,content_hash,category_manual")
    .gte("date", minDate)
    .lte("date", maxDate);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return (data ?? []).map((row) => ({
    id: String(row.id),
    date: String(row.date).slice(0, 10),
    label: String(row.label ?? ""),
    amount: Number(row.amount),
    categoryManual: row.category_manual === true,
    content_hash: row.content_hash ?? null
  }));
}

async function resolvePowensFuzzyImportRows(
  client: SupabaseServer,
  toInsert: Array<ImportTx & { content_hash: string }>
): Promise<{
  toInsert: Array<ImportTx & { content_hash: string }>;
  fuzzyMerge: Array<
    ImportTx & { content_hash: string; id: string; categoryManual: boolean; refreshLabelDate: boolean }
  >;
}> {
  if (!toInsert.length) return { toInsert, fuzzyMerge: [] };

  const dates = toInsert.map((row) => row.date).sort();
  const minDate = shiftIsoDate(dates[0]!, -POWENS_COMING_SETTLED_DEDUPE_DAY_WINDOW);
  const maxDate = shiftIsoDate(dates[dates.length - 1]!, POWENS_COMING_SETTLED_DEDUPE_DAY_WINDOW);
  const stored = await fetchStoredTransactionsBetween(client, minDate, maxDate);

  const fuzzyMerge: Array<
    ImportTx & { content_hash: string; id: string; categoryManual: boolean; refreshLabelDate: boolean }
  > = [];
  const keptInsert: Array<ImportTx & { content_hash: string }> = [];
  const matchedIds = new Set<string>();

  for (const row of toInsert) {
    const match = stored.find(
      (candidate) =>
        !matchedIds.has(candidate.id) &&
        isNearDuplicateCardPayment(
          candidate.label,
          candidate.amount,
          candidate.date,
          row.label,
          row.amount,
          row.date,
          POWENS_COMING_SETTLED_DEDUPE_DAY_WINDOW
        )
    );
    if (match) {
      matchedIds.add(match.id);
      fuzzyMerge.push({
        ...row,
        id: match.id,
        categoryManual: match.categoryManual,
        refreshLabelDate:
          isPowensComingStoredLabel(match.label) && !isPowensComingStoredLabel(row.label)
      });
      continue;
    }
    keptInsert.push(row);
  }

  const dedupedInsert: Array<ImportTx & { content_hash: string }> = [];
  for (const row of keptInsert) {
    const dup = dedupedInsert.some((existing) =>
      isNearDuplicateCardPayment(
        existing.label,
        existing.amount,
        existing.date,
        row.label,
        row.amount,
        row.date,
        POWENS_COMING_SETTLED_DEDUPE_DAY_WINDOW
      )
    );
    if (!dup) dedupedInsert.push(row);
  }

  return { toInsert: dedupedInsert, fuzzyMerge };
}

/** Supprime les lignes [En cours] en base lorsqu'un jumeau comptabilisé existe. */
async function dedupeStoredPowensComingTransactions(client: SupabaseServer): Promise<number> {
  const start = trailingTwelveMonthStartDateIso();
  const stored = await fetchStoredTransactionsBetween(client, start, "2099-12-31");
  const comingRows = stored.filter((row) => isPowensComingStoredLabel(row.label));
  if (!comingRows.length) return 0;

  const settledRows = stored.filter((row) => !isPowensComingStoredLabel(row.label));
  const toDelete = comingRows
    .filter((coming) =>
      settledRows.some(
        (settled) =>
          settled.id !== coming.id &&
          isNearDuplicateCardPayment(
            coming.label,
            coming.amount,
            coming.date,
            settled.label,
            settled.amount,
            settled.date,
            POWENS_COMING_SETTLED_DEDUPE_DAY_WINDOW
          )
      )
    )
    .map((row) => row.id);

  if (!toDelete.length) return 0;
  const { error } = await client.from("transactions").delete().in("id", toDelete);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return toDelete.length;
}

export async function syncMonthlyMetricsFromDb(client: SupabaseServer) {
  const {
    data: { user }
  } = await client.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  // Pro only, stable pagination. A single PostgREST request is capped at 1,000
  // rows and the personal history must never enter the company KPI cache.
  const txs: DashboardTx[] = [];
  const pageSize = 1000;
  const maxRows = 125_000;
  let expectedCount: number | null = null;
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const { data: rows, error, count } = await client
      .from("transactions")
      .select("id,date,amount,label,category,category_manual,company,scope", { count: "exact" })
      .eq("user_id", user.id)
      .or("scope.eq.pro,scope.is.null")
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    if (count == null || count > maxRows || (expectedCount !== null && count !== expectedCount)) {
      throw new Error("Historique professionnel incomplet : indicateurs conservés.");
    }
    expectedCount = count;
    const chunk = rows ?? [];
    for (const r of chunk) {
      txs.push({ id: String(r.id), date: String(r.date).slice(0, 10),
        label: String(r.label ?? ""), category: String(r.category ?? ""),
        amount: Number(r.amount), company: String(r.company ?? "").trim(),
        scope: "pro", categoryManual: r.category_manual === true });
    }
    if (txs.length >= expectedCount) break;
    if (chunk.length < pageSize) throw new Error("Historique professionnel incomplet : indicateurs conservés.");
  }
  if (expectedCount === null || txs.length !== expectedCount || new Set(txs.map(tx => tx.id)).size !== expectedCount) {
    throw new Error("Historique professionnel incomplet : indicateurs conservés.");
  }

  // Rebuild prior years as well: a January rollover must not leave January of
  // the previous year with the stale or truncated indicator cache.
  const now = new Date();
  const currentMonth = now.toISOString().slice(0, 7);
  const years = [...new Set([...txs.map(tx => Number(tx.date.slice(0, 4))).filter(y => Number.isInteger(y) && y >= 2000 && y <= now.getUTCFullYear()), now.getUTCFullYear()])].sort((a,b)=>a-b);
  const metrics = years.flatMap(year => computeMetricsFromTransactions(txs, new Date(Date.UTC(year, 11, 31))))
    .filter(metric => metric.month <= currentMonth);
  if (!metrics.length) return;

  const payload = metrics.map((m) => ({
    user_id: user.id,
    month: m.month,
    revenue: m.revenue,
    expenses: m.expenses
  }));

  const { error: upErr } = await client
    .from("monthly_metrics")
    .upsert(payload, { onConflict: "user_id,month" });
  if (upErr) throw Object.assign(new Error(upErr.message), { code: upErr.code });
}

async function fetchLatestMetrics(client: SupabaseServer) {
  const { data: metricsRows, error } = await client
    .from("monthly_metrics")
    .select("month,revenue,expenses")
    .order("month", { ascending: false })
    .limit(12);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return [...(metricsRows ?? [])].reverse().map((m) => ({
    month: m.month,
    revenue: Number(m.revenue),
    expenses: Number(m.expenses)
  }));
}

export async function importTransactionsWithClient(
  client: SupabaseServer,
  transactions: ImportTx[],
  meta: { sourceFilename: string | null; format: "qonto" | "generic" | "bankin" | "powens"; fileHash: string | null },
  options: {missingOnly?:boolean} = {}
): Promise<{
  inserted: Array<{
    id: string;
    date: string;
    label: string;
    category: string;
    amount: number;
    company: string;
    bankName?: string | null;
  }>;
  metrics: Array<{ month: string; revenue: number; expenses: number }>;
  skippedInFile: number;
  merged: number;
  importSessionId: string | null;
  fileAlreadyImported?: boolean;
}> {
  const validated = validateImport(transactions, meta);
  transactions = validated.rows;
  meta = validated.meta;
  if (transactions.length === 0) {
    await syncMonthlyMetricsFromDb(client);
    const metrics = await fetchLatestMetrics(client);
    return { inserted: [], metrics, skippedInFile: 0, merged: 0, importSessionId: null };
  }

  const importRows = transactions.map((t) => ({
    ...t,
    category: mapExpenseCategoryLabel(t.category),
    bankName: t.bankName?.trim() || null
  }));

  const originalCount = importRows.length;

  let fileHashSupported = true;

  if (meta.fileHash) {
    const lookup = await client
      .from("import_sessions")
      .select("id,created_at,source_filename")
      .eq("file_hash", meta.fileHash)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookup.error && isMissingColumnError(lookup.error, "file_hash")) {
      fileHashSupported = false;
    } else if (lookup.error) {
      throw Object.assign(new Error(lookup.error.message), { code: lookup.error.code });
    } else if (lookup.data?.id) {
      await syncMonthlyMetricsFromDb(client);
      const metrics = await fetchLatestMetrics(client);
      return {
        inserted: [],
        metrics,
        skippedInFile: 0,
        merged: 0,
        importSessionId: lookup.data.id,
        fileAlreadyImported: true
      };
    }
  }

  const sessionInsertBase = {
    source_filename: meta.sourceFilename,
    format: meta.format,
    row_count: originalCount,
    inserted_count: 0,
    skipped_duplicate_count: 0
  };
  const sessionInsertPayload =
    fileHashSupported && meta.fileHash
      ? { ...sessionInsertBase, file_hash: meta.fileHash }
      : sessionInsertBase;
  let sessionInsert = await client
    .from("import_sessions")
    .insert(sessionInsertPayload)
    .select("id")
    .single();

  if (sessionInsert.error && isMissingColumnError(sessionInsert.error, "file_hash")) {
    sessionInsert = await client
      .from("import_sessions")
      .insert(sessionInsertBase)
      .select("id")
      .single();
  }
  if (sessionInsert.error) throw Object.assign(new Error(sessionInsert.error.message), { code: sessionInsert.error.code });
  const importSessionId = sessionInsert.data!.id;

  const { unique: prepared, skippedInFile } = dedupeImportRows(importRows);
  const hashes = prepared.map((p) => p.content_hash);
  const existingRows = await fetchExistingRowsByContentHashes(client, hashes);

  type PreparedRow = (typeof prepared)[number];

  let toInsert: PreparedRow[] = [];
  let toMerge: Array<{ id: string; categoryManual: boolean; refreshLabelDate?: boolean } & PreparedRow> =
    [];

  for (const p of prepared) {
    const existing = existingRows.get(p.content_hash);
    if (existing) {
      toMerge.push({
        ...p,
        id: existing.id,
        categoryManual: existing.categoryManual,
        refreshLabelDate: false
      });
    } else {
      toInsert.push(p);
    }
  }

  if (meta.format === "powens" && toInsert.length > 0) {
    const fuzzy = await resolvePowensFuzzyImportRows(client, toInsert);
    toInsert = fuzzy.toInsert;
    toMerge.push(...fuzzy.fuzzyMerge);
  }

  type InsertedPayload = {
    date: string;
    label: string;
    category: string;
    amount: number;
    balance: number | null;
    company: string;
    bank_name: string | null;
    scope: "pro" | "personal";
    content_hash: string;
    import_session_id: string;
  };
  const insertedPayload: InsertedPayload[] = toInsert.map((p) => ({
    date: p.date,
    label: p.label,
    category: p.category,
    amount: p.amount,
    balance: p.balance ?? null,
    company: p.company,
    bank_name: p.bankName ?? null,
    scope: p.scope === "personal" ? "personal" : "pro",
    content_hash: p.content_hash,
    import_session_id: importSessionId
  }));
  const insertedRowsAgg: Array<{
    id: string;
    date: string;
    label: string;
    category: string;
    amount: number;
    company: string;
    bankName?: string | null;
    scope: "pro" | "personal";
  }> = [];

  const batchSize = 200;
  for (let i = 0; i < insertedPayload.length; i += batchSize) {
    const slice = insertedPayload.slice(i, i + batchSize);
    if (!slice.length) continue;
    const attempt = await client
      .from("transactions")
      .insert(slice)
      .select("id,date,label,category,amount,company,bank_name,scope");
    if (attempt.error) throw Object.assign(new Error(attempt.error.message), { code: attempt.error.code });
    const batchInserted = attempt.data;
    for (const r of batchInserted ?? []) {
      insertedRowsAgg.push({
        id: r.id,
        date: String(r.date).slice(0, 10),
        label: r.label,
        category: r.category,
        amount: Number(r.amount),
        company: String(r.company ?? ""),
        bankName: String(r.bank_name ?? "").trim() || null,
        scope: r.scope === "personal" ? "personal" : "pro"
      });
    }
  }

  const existingSkipped = options.missingOnly ? toMerge.length : 0;
  if(options.missingOnly)toMerge=[];
  const mergeBatch = 25;
  for (let i = 0; i < toMerge.length; i += mergeBatch) {
    const slice = toMerge.slice(i, i + mergeBatch);
    const results = await Promise.all(
      slice.map(async (row) => {
        const baseUpdate = {
          ...(row.categoryManual ? {} : { category: row.category }),
          ...(row.refreshLabelDate
            ? { label: row.label, date: row.date, content_hash: row.content_hash }
            : {}),
          bank_name: row.bankName ?? null,
          import_session_id: importSessionId,
          balance: row.balance ?? null
        };
        return client.from("transactions").update(baseUpdate).eq("id", row.id);
      })
    );
    const firstError = results.find((result) => result.error)?.error;
    if (firstError) throw Object.assign(new Error(firstError.message), { code: firstError.code });
  }

  const merged = toMerge.length;
  const insertedCount = insertedRowsAgg.length;

  const { error: sessionUpdateErr } = await client
    .from("import_sessions")
    .update({
      inserted_count: insertedCount,
      skipped_duplicate_count: skippedInFile + existingSkipped
    })
    .eq("id", importSessionId);

  if (sessionUpdateErr) throw Object.assign(new Error(sessionUpdateErr.message), { code: sessionUpdateErr.code });

  await syncMonthlyMetricsFromDb(client);
  if (meta.format === "powens") {
    try {
      await dedupeStoredPowensComingTransactions(client);
    } catch (error) {
      console.error("[import] dedupe Powens [En cours]:", error);
    }
  }
  revalidatePath("/dashboard");

  const metrics = await fetchLatestMetrics(client);

  return {
    inserted: insertedRowsAgg,
    metrics,
    skippedInFile,
    merged,
    importSessionId
  };
}


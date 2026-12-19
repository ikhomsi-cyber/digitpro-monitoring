import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/hiway-workspace/route";

const mock = vi.hoisted(() => ({
  client: vi.fn(), getUser: vi.fn(), cookies: vi.fn(),
  ledger: vi.fn(), invoices: vi.fn(), advances: vi.fn()
}));
vi.mock("next/headers", () => ({ cookies: mock.cookies }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mock.client }));
vi.mock("@/lib/gmail/hiway-invoice-store", () => ({ loadStoredHiwayInvoices: mock.invoices }));
vi.mock("@/lib/supabase/fetch-all-transactions", () => ({
  loadUserProfessionalTransactionsFromSupabase: mock.ledger,
  loadUserTaggedBusinessAdvancesFromSupabase: mock.advances
}));
const user = "test-owner";
const client = { auth: { getUser: mock.getUser } };
const call = (query = "?year=2026") => GET(new Request("https://digitpro.example/api/hiway-workspace" + query));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VERCEL_ENV", "production");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-19T13:00:00Z"));
  mock.client.mockResolvedValue(client);
  mock.getUser.mockResolvedValue({ data: { user: { id: user } } });
  mock.cookies.mockResolvedValue({ get: () => undefined });
  mock.ledger.mockResolvedValue({ transactions: [], errorMessage: null });
  mock.invoices.mockResolvedValue([]);
  mock.advances.mockResolvedValue([]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("Hiway live route", () => {
  it("denies unauthenticated access before reading any data", async () => {
    mock.getUser.mockResolvedValue({ data: { user: null } });
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    for (const fn of [mock.ledger, mock.invoices, mock.advances]) expect(fn).not.toHaveBeenCalled();
  });
  it("uses only the authenticated user id and bounded reporting period", async () => {
    const res = await call("?year=2025&user_id=other");
    expect(res.status).toBe(200);
    expect((await res.json()).source).toBe("digitpro");
    expect(mock.ledger).toHaveBeenCalledWith(client, user, "2025-12-31");
    expect(mock.invoices).toHaveBeenCalledWith(client, user);
    expect(mock.advances).toHaveBeenCalledWith(client, user, "2025-01-01", "2025-12-31");
  });
  it("keeps masked and preview sessions out of the sources", async () => {
    mock.cookies.mockResolvedValue({ get: (name: string) => name === "sasu_dashboard_dummy_data" ? { value: "true" } : undefined });
    expect((await (await call()).json()).status).toBe("disconnected");
    mock.cookies.mockResolvedValue({ get: () => undefined });
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await (await call()).json()).status).toBe("disconnected");
    for (const fn of [mock.ledger, mock.invoices, mock.advances]) expect(fn).not.toHaveBeenCalled();
  });
  it("does not issue unsafe database calls for invalid exercises", async () => {
    for (const year of ["2027", "2021", "2026-01", ""]) expect((await call("?year=" + year)).status).toBe(400);
    expect(mock.client).not.toHaveBeenCalled();
  });
});

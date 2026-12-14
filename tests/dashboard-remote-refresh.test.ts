import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDashboardRemoteRefresh } from "@/hooks/useDashboardRemoteRefresh";

const { sync, warn, success, message, error, notifyCategories } = vi.hoisted(() => ({
  sync: vi.fn(), warn: vi.fn(), success: vi.fn(), message: vi.fn(), error: vi.fn(), notifyCategories: vi.fn()
}));
vi.mock("react", () => ({ useCallback: (callback: unknown) => callback }));
vi.mock("sonner", () => ({ toast: { warning: warn, success, message, error } }));
vi.mock("@/app/dashboard/actions", () => ({ safeSyncQontoTransactionsFromApi: sync }));
vi.mock("@/lib/categorisation-refresh-bus", () => ({ requestCategorisationRefresh: notifyCategories }));

describe("dashboard refresh notifications", () => {
  beforeEach(() => vi.resetAllMocks());

  it("does not claim fresh Qonto data when only the local reload succeeded", async () => {
    sync.mockResolvedValue({ ok: false, error: "Qonto indisponible" });
    const refresh = vi.fn().mockResolvedValue(true);
    const result = await useDashboardRemoteRefresh({ refreshDashboardTransactions: refresh }).refreshWithQontoSync("pull");

    expect(refresh).toHaveBeenCalledOnce();
    expect(result).toEqual({ refreshed: true, insertedFromSync: 0 });
    expect(warn).toHaveBeenCalledOnce();
    expect(success).not.toHaveBeenCalled();
    expect(message).not.toHaveBeenCalled();
  });

  it("does not contact Qonto or show a Qonto result in demo mode", async () => {
    const refresh = vi.fn().mockResolvedValue(true);
    await useDashboardRemoteRefresh({ refreshDashboardTransactions: refresh, demoMode: true }).refreshWithQontoSync("pull");

    expect(sync).not.toHaveBeenCalled();
    expect(message).toHaveBeenCalledExactlyOnceWith("Mode démo", { description: "Synchronisation Qonto désactivée." });
  });
});

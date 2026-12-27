import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_DELETION_REASON_LABELS, USER_OWNED_TABLES, readDeletionReason } from "@/lib/accountDeletion";
import type { Account } from "@/lib/server/account";

const currentSession = vi.fn();
const endSession = vi.fn();
const asServer = vi.fn();

vi.mock("@/lib/server/account", () => ({
  currentSession: (...args: unknown[]) => currentSession(...args),
  endSession: (...args: unknown[]) => endSession(...args),
}));

vi.mock("@/lib/server/supabase", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/supabase")>();
  return { ...actual, asServer: (...args: unknown[]) => asServer(...args) };
});

import { POST as removeAccount } from "@/app/api/account/delete/route";

const post = (body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request("http://site.test/api/account/delete", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { host: "site.test", ...headers },
  });

const unpaid = (): Account => ({
  user_id: "user-1",
  email: "a@example.com",
  stripe_customer_id: null,
  stripe_subscription_id: null,
  livemode: null,
  plan_interval: null,
  status: null,
  current_period_start: null,
  current_period_end: null,
  cancels_at: null,
  checkout_session_id: null,
  checked_at: null,
});

const paid = (): Account => ({
  ...unpaid(),
  stripe_customer_id: "cus_1",
  stripe_subscription_id: "sub_1",
  livemode: false,
  plan_interval: "yearly",
  status: "active",
  current_period_start: new Date().toISOString(),
  current_period_end: new Date(Date.now() + 86_400_000).toISOString(),
  checked_at: new Date().toISOString(),
});

function mockAdmin() {
  const deleted: { table: string; userId: string }[] = [];
  const events: Record<string, unknown>[] = [];
  const deletedUsers: string[] = [];
  asServer.mockReturnValue({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { start_date: "2027-01-01" }, error: null }),
        }),
      }),
      delete: () => ({
        eq: async (_column: string, userId: string) => {
          deleted.push({ table, userId });
          return { error: null };
        },
      }),
      insert: async (row: Record<string, unknown>) => {
        events.push(row);
        return { error: null };
      },
    }),
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          deletedUsers.push(id);
          return { error: null };
        },
      },
    },
  });
  return { deleted, events, deletedUsers };
}

beforeEach(() => {
  currentSession.mockReset();
  endSession.mockReset();
  asServer.mockReset();
  endSession.mockResolvedValue(undefined);
  vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
  vi.stubEnv("STRIPE_SECRET_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("account deletion reasons", () => {
  it("keeps a known code and drops anything else", () => {
    expect(readDeletionReason("too_expensive")).toBe("too_expensive");
    expect(readDeletionReason("Too expensive")).toBeNull();
    expect(readDeletionReason("nope")).toBeNull();
    expect(readDeletionReason(undefined)).toBeNull();
    expect(ACCOUNT_DELETION_REASON_LABELS.just_trying).toBe("Just trying it out");
  });
});

describe("POST /api/account/delete", () => {
  it("returns 401 when nobody is signed in", async () => {
    currentSession.mockResolvedValue(null);
    const admin = mockAdmin();
    expect((await removeAccount(post({ confirm: "DELETE" }))).status).toBe(401);
    expect(admin.deleted).toHaveLength(0);
    expect(admin.deletedUsers).toHaveLength(0);
  });

  it("returns 400 when confirm is missing or wrong", async () => {
    currentSession.mockResolvedValue({ account: unpaid(), token: "tok" });
    mockAdmin();
    expect((await removeAccount(post({}))).status).toBe(400);
    expect((await removeAccount(post({ confirm: "delete" }))).status).toBe(400);
    expect((await removeAccount(post({ confirm: "PLEASE" }))).status).toBe(400);
  });

  it("returns 409 for an active subscription only while the paywall is on", async () => {
    currentSession.mockResolvedValue({ account: paid(), token: "tok" });
    const admin = mockAdmin();
    const blocked = await removeAccount(post({ confirm: "DELETE" }));
    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toEqual({ code: "active_subscription" });
    expect(admin.deletedUsers).toHaveLength(0);

    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    const allowed = await removeAccount(post({ confirm: "DELETE", reason: "just_trying" }));
    expect(allowed.status).toBe(200);
    expect(admin.deletedUsers).toEqual(["user-1"]);
  });

  it("deletes every user table and the auth user, and ignores a user id in the body", async () => {
    currentSession.mockResolvedValue({ account: unpaid(), token: "tok" });
    const admin = mockAdmin();
    const res = await removeAccount(post({ confirm: "DELETE", reason: "not-a-code", user_id: "other-user" }));
    expect(res.status).toBe(200);
    expect(admin.deleted.map((row) => row.table)).toEqual([...USER_OWNED_TABLES]);
    expect(admin.deleted.every((row) => row.userId === "user-1")).toBe(true);
    expect(admin.deletedUsers).toEqual(["user-1"]);
    expect(admin.events).toEqual([{ reason: null, plan_day: expect.any(Number) }]);
    expect(endSession).toHaveBeenCalledOnce();
  });
});

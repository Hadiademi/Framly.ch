import { describe, expect, it, vi, beforeEach } from "vitest";

// The gift email (comp_granted) is rendered at send time from the live
// subscription row: an active gift is sent with its plan and end date; a gift
// revoked (or replaced by a paid plan) before the cron ran is skipped.
const { createAdminClient } = vi.hoisted(() => {
  process.env.RESEND_API_KEY = "re_test";
  return { createAdminClient: vi.fn() };
});
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("@/lib/observability", () => ({ captureError: vi.fn() }));

import { drainEmailOutbox } from "@/lib/email";

type Result = { data: unknown; error: null };

function builder(result: Result, onUpdate?: (payload: unknown) => void) {
  const b: Record<string, unknown> = {};
  const chain = () => b;
  for (const m of ["select", "eq", "order", "limit", "single", "maybeSingle"]) b[m] = vi.fn(chain);
  b.update = vi.fn((payload: unknown) => {
    onUpdate?.(payload);
    return b;
  });
  b.then = ((ok: (v: Result) => unknown) => Promise.resolve(result).then(ok)) as PromiseLike<Result>["then"];
  return b;
}

// email_outbox reads come in two batches: the main one (`.or(...)`, everything
// pending except parked welcome rows) and the parked one
// (`.eq("last_error", …)`). Each test says what each batch returns.
type Query = unknown[][];

function outboxBuilder(fresh: unknown[], parked: unknown[], onUpdate: (p: unknown) => void, queries: Query[]) {
  const b: Record<string, unknown> = {};
  const calls: unknown[][] = [];
  for (const m of ["select", "eq", "or", "order", "limit"])
    b[m] = vi.fn((...args: unknown[]) => {
      calls.push([m, ...args]);
      return b;
    });
  b.update = vi.fn((payload: unknown) => {
    onUpdate(payload);
    return b;
  });
  b.then = ((ok: (v: Result) => unknown) => {
    queries.push(calls);
    const isParked = calls.some(([m, col]) => m === "eq" && col === "last_error");
    return Promise.resolve({ data: isParked ? parked : fresh, error: null }).then(ok);
  }) as PromiseLike<Result>["then"];
  return b;
}

function fakeAdmin(
  subscription: unknown,
  opts: {
    fresh?: unknown[];
    parked?: unknown[];
    emailConfirmedAt?: string | null;
  } = {}
) {
  const updates: unknown[] = [];
  const queries: Query[] = [];
  const fresh = opts.fresh ?? [
    { id: 1, recipient_id: "u1", kind: "comp_granted", shoot_id: null, shoot_title: null, attempts: 0, created_at: new Date().toISOString(), last_error: null },
  ];
  const from = vi.fn((table: string) => {
    if (table === "email_outbox")
      return outboxBuilder(fresh, opts.parked ?? [], (p) => updates.push(p), queries);
    if (table === "profiles") return builder({ data: { display_name: "Marko", locale: "de" }, error: null });
    if (table === "subscriptions") return builder({ data: subscription, error: null });
    throw new Error(`unexpected table ${table}`);
  });
  const confirmedAt = opts.emailConfirmedAt === undefined ? "2026-01-01T00:00:00Z" : opts.emailConfirmedAt;
  return {
    from,
    updates,
    queries,
    auth: {
      admin: {
        getUserById: vi
          .fn()
          .mockResolvedValue({ data: { user: { email: "m@example.ch", email_confirmed_at: confirmedAt } } }),
      },
    },
  };
}

describe("drainEmailOutbox — gift email", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
  });

  it("sends an active gift with its plan and end date", async () => {
    const admin = fakeAdmin({ plan: "premium", source: "admin_comp", comp_until: "2099-01-07T12:00:00Z" });
    createAdminClient.mockReturnValue(admin);

    const res = await drainEmailOutbox();

    expect(res.sent).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.subject).toBe("Ein Geschenk für dich: Framly Premium");
    expect(body.html).toContain("7. Januar 2099");
    expect(admin.updates).toContainEqual(expect.objectContaining({ status: "sent" }));
  });

  it("skips a gift that is no longer active, without sending", async () => {
    const admin = fakeAdmin({ plan: "premium", source: "stripe", comp_until: null });
    createAdminClient.mockReturnValue(admin);

    await drainEmailOutbox();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(admin.updates).toContainEqual(
      expect.objectContaining({ status: "sent", last_error: "skipped: no active gift" })
    );
  });
});

// Welcome email waits for a confirmed address: someone typing another
// person's email in the order form sends them only the code email.
describe("drainEmailOutbox — welcome waits for confirmation", () => {
  const fetchMock = vi.fn();
  const DAY = 86_400_000;
  const welcome = (ageMs: number, extra: Record<string, unknown> = {}) => ({
    id: 7,
    recipient_id: "u1",
    kind: "welcome",
    shoot_id: null,
    shoot_title: null,
    attempts: 0,
    created_at: new Date(Date.now() - ageMs).toISOString(),
    last_error: null,
    ...extra,
  });
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
  });

  it("keeps a young welcome for an unconfirmed address pending, without sending", async () => {
    const admin = fakeAdmin(null, { fresh: [welcome(2 * DAY)], emailConfirmedAt: null });
    createAdminClient.mockReturnValue(admin);

    const res = await drainEmailOutbox();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.sent).toBe(0);
    expect(res.failed).toBe(0);
    // parked, never sent or failed
    expect(admin.updates).toEqual([{ last_error: "waiting for confirmation" }]);
  });

  it("gives up after 7 days: marked sent with skipped: unconfirmed", async () => {
    const admin = fakeAdmin(null, {
      fresh: [],
      parked: [welcome(7 * DAY + 60_000, { last_error: "waiting for confirmation" })],
      emailConfirmedAt: null,
    });
    createAdminClient.mockReturnValue(admin);

    await drainEmailOutbox();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(admin.updates).toEqual([
      expect.objectContaining({ status: "sent", last_error: "skipped: unconfirmed" }),
    ]);
  });

  it("sends a parked welcome once the address is confirmed", async () => {
    const admin = fakeAdmin(null, {
      fresh: [],
      parked: [welcome(DAY, { last_error: "waiting for confirmation" })],
    });
    createAdminClient.mockReturnValue(admin);

    const res = await drainEmailOutbox();

    expect(res.sent).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(admin.updates).toContainEqual(expect.objectContaining({ status: "sent", last_error: null }));
  });

  it("sends a welcome for a confirmed address right away", async () => {
    const admin = fakeAdmin(null, { fresh: [welcome(60_000)] });
    createAdminClient.mockReturnValue(admin);

    const res = await drainEmailOutbox();

    expect(res.sent).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("parked rows have their own batch, so they never hold up other mail", async () => {
    const parked = Array.from({ length: 25 }, (_, i) =>
      welcome(DAY, { id: 100 + i, last_error: "waiting for confirmation" })
    );
    const admin = fakeAdmin(
      { plan: "premium", source: "admin_comp", comp_until: "2099-01-07T12:00:00Z" },
      { parked, emailConfirmedAt: null }
    );
    createAdminClient.mockReturnValue(admin);

    const res = await drainEmailOutbox();

    // the comp_granted row from the main batch still goes out
    expect(res.sent).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const main = admin.queries.find((q) => q.some(([m]) => m === "or"));
    expect(main).toContainEqual(["or", "last_error.is.null,last_error.neq.waiting for confirmation"]);
  });
});

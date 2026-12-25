import { beforeEach, describe, expect, it, vi } from "vitest";

// cancelShootAction: since 20261013130000 the database refuses to cancel a
// booking on/after the shoot day or while a dispute is open. The client must
// see why ("booking_past" / "dispute_open"), not a generic failure.
const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
const { notifyEmail } = vi.hoisted(() => ({ notifyEmail: vi.fn() }));

const { getProfile } = vi.hoisted(() => ({ getProfile: vi.fn() }));
const { rateLimit } = vi.hoisted(() => ({ rateLimit: vi.fn() }));

vi.mock("@/lib/auth", () => ({ getSessionUser, getFreshUser: getSessionUser, getProfile }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/email", () => ({ notifyEmail }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit }));
const { getLocale } = vi.hoisted(() => ({ getLocale: vi.fn() }));
vi.mock("next-intl/server", async () => {
  const messages = {
    de: (await import("../../i18n/messages/de.json")).default,
    fr: (await import("../../i18n/messages/fr.json")).default,
    en: (await import("../../i18n/messages/en.json")).default,
  } as Record<string, unknown>;
  return {
    getLocale,
    getTranslations: async ({ locale }: { locale: string }) =>
      (key: string, vars: Record<string, string> = {}) => {
        const raw = key
          .split(".")
          .reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], messages[locale]) as string;
        return raw.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
      },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { sendNewShootNotice } = vi.hoisted(() => ({ sendNewShootNotice: vi.fn() }));
vi.mock("@/lib/emails/new-shoot-notice", () => ({ sendNewShootNotice }));
// Run the after() callback right away so the test can observe it.
const { after } = vi.hoisted(() => ({
  after: vi.fn((cb: () => unknown) => void cb()),
}));
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/observability", () => ({ captureError: vi.fn() }));
const { trackShootFormEvent } = vi.hoisted(() => ({ trackShootFormEvent: vi.fn() }));
vi.mock("@/lib/actions/shoot-form-tracking", () => ({ trackShootFormEvent }));

import { acceptBidAction, cancelShootAction, createShootAction, updateShootAction } from "./shoots";

function fakeUpdate(result: { data: unknown; error: unknown }) {
  const select = vi.fn().mockResolvedValue(result);
  const chain = { eq: vi.fn(() => chain), select };
  createClient.mockResolvedValue({ from: vi.fn(() => ({ update: vi.fn(() => chain) })) });
}

beforeEach(() => {
  vi.clearAllMocks();
  getSessionUser.mockResolvedValue({ id: "client-1" });
  getLocale.mockResolvedValue("de");
});

describe("cancelShootAction", () => {
  it("says the shoot day has been reached", async () => {
    fakeUpdate({ data: null, error: { code: "P0001", message: "booking_past" } });
    await expect(cancelShootAction("shoot-1")).resolves.toEqual({ ok: false, error: "booking_past" });
    expect(notifyEmail).not.toHaveBeenCalled();
  });

  it("says a dispute is open", async () => {
    fakeUpdate({ data: null, error: { code: "P0001", message: "dispute_open" } });
    await expect(cancelShootAction("shoot-1")).resolves.toEqual({ ok: false, error: "dispute_open" });
  });

  it("keeps other database errors generic", async () => {
    fakeUpdate({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(cancelShootAction("shoot-1")).resolves.toEqual({ ok: false, error: "generic" });
  });
});

// After accepting, the client is offered "Message <photographer>" straight
// away; the conversation is opened by the assign trigger, so the action looks
// it up and hands its id back.
function fakeAccept(rows: Record<string, unknown>) {
  createClient.mockResolvedValue({
    rpc: vi.fn().mockResolvedValue({ error: null }),
    from: vi.fn((table: string) => {
      const chain = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        maybeSingle: vi.fn().mockResolvedValue({ data: rows[table] ?? null }),
      };
      return chain;
    }),
  });
}

describe("acceptBidAction", () => {
  it("returns the conversation the booking opened", async () => {
    fakeAccept({
      bids: { photographer_id: "photog-1", shoot_id: "shoot-1" },
      shoots: { title: "Hochzeit" },
      conversations: { id: "conv-1" },
    });
    await expect(acceptBidAction("bid-1")).resolves.toEqual({ ok: true, conversationId: "conv-1" });
    expect(notifyEmail).toHaveBeenCalledWith(expect.objectContaining({ kind: "bid_accepted", shootId: "shoot-1" }));
  });

  it("says that nothing can be accepted once the day has passed", async () => {
    createClient.mockResolvedValue({
      rpc: vi.fn().mockResolvedValue({ error: { code: "P0001", message: "shoot date passed" } }),
    });
    await expect(acceptBidAction("bid-1")).resolves.toEqual({ ok: false, error: "shoot_closed" });
    expect(notifyEmail).not.toHaveBeenCalled();
  });

  it("still reports success when the conversation can't be found", async () => {
    fakeAccept({ bids: { photographer_id: "photog-1", shoot_id: "shoot-1" } });
    await expect(acceptBidAction("bid-1")).resolves.toEqual({ ok: true, conversationId: null });
  });
});

// "Noch unklar": an open budget is stored as null/null, never as stale numbers.
const openShoot = {
  title: "Hochzeit in Zermatt",
  type: "wedding",
  discipline: "photo",
  brief: "Dokumentarischer Stil im Detail beschrieben.",
  locationCity: "Zermatt",
  locationPostcode: "3920",
  canton: "VS",
  shootDate: "2099-08-14",
  durationHours: 10,
  budgetUnclear: true,
  budgetMinChf: Number.NaN,
  budgetMaxChf: undefined,
};

// The form's own report of a published order got lost when it left the page.
describe("the order form's funnel", () => {
  function fakeInsert(result: { data: unknown; error: unknown }) {
    rateLimit.mockResolvedValue(true);
    getProfile.mockResolvedValue({ role: "client" });
    createClient.mockResolvedValue({
      from: vi.fn(() => ({
        insert: () => ({ select: () => ({ single: vi.fn().mockResolvedValue(result) }) }),
      })),
    });
  }

  it("counts an order as published with the visit it came from", async () => {
    fakeInsert({ data: { id: "s1" }, error: null });
    await createShootAction(openShoot, "visit-1");
    expect(trackShootFormEvent).toHaveBeenCalledExactlyOnceWith({
      visitId: "visit-1",
      event: "published",
      locale: "de",
    });
  });

  it("counts nothing when the order was not saved, or came without a visit", async () => {
    fakeInsert({ data: null, error: { code: "XX000", message: "boom" } });
    await createShootAction(openShoot, "visit-1");
    fakeInsert({ data: { id: "s1" }, error: null });
    await createShootAction(openShoot);
    expect(trackShootFormEvent).not.toHaveBeenCalled();
  });
});

describe("open budget", () => {
  it("createShootAction inserts null budgets", async () => {
    rateLimit.mockResolvedValue(true);
    getProfile.mockResolvedValue({ role: "client" });
    const insert = vi.fn(() => ({
      select: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "s1" }, error: null }) }),
    }));
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
    await expect(createShootAction(openShoot)).resolves.toEqual({ ok: true, id: "s1" });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ budget_min_chf: null, budget_max_chf: null })
    );
  });

  it("createShootAction stores the hour, or null while it is open", async () => {
    rateLimit.mockResolvedValue(true);
    getProfile.mockResolvedValue({ role: "client" });
    const insert = vi.fn(() => ({
      select: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "s1" }, error: null }) }),
    }));
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
    await createShootAction({ ...openShoot, startTime: "17:30" });
    await createShootAction({ ...openShoot, startTime: "" });
    expect(insert).toHaveBeenNthCalledWith(1, expect.objectContaining({ start_time: "17:30" }));
    expect(insert).toHaveBeenNthCalledWith(2, expect.objectContaining({ start_time: null }));
    await expect(createShootAction({ ...openShoot, startTime: "25:00" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
  });

  it("createShootAction drops stale numbers when budgetUnclear is set", async () => {
    rateLimit.mockResolvedValue(true);
    getProfile.mockResolvedValue({ role: "client" });
    const insert = vi.fn(() => ({
      select: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "s1" }, error: null }) }),
    }));
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
    await createShootAction({ ...openShoot, budgetMinChf: 100, budgetMaxChf: 200 });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ budget_min_chf: null, budget_max_chf: null })
    );
  });

  it("updateShootAction writes null budgets", async () => {
    const update = vi.fn();
    const chain = { eq: vi.fn(() => chain), select: vi.fn().mockResolvedValue({ data: [{ id: "s1" }], error: null }) };
    update.mockReturnValue(chain);
    createClient.mockResolvedValue({ from: vi.fn(() => ({ update })) });
    await expect(updateShootAction("s1", openShoot)).resolves.toEqual({ ok: true });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ budget_min_chf: null, budget_max_chf: null })
    );
  });
});

describe("automatic title", () => {
  function fakeInsert() {
    rateLimit.mockResolvedValue(true);
    getProfile.mockResolvedValue({ role: "client" });
    const insert = vi.fn(() => ({
      select: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "s1" }, error: null }) }),
    }));
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
    return insert;
  }

  it.each([
    ["de", "Hochzeit in Zermatt"],
    ["fr", "Mariage à Zermatt"],
    ["en", "Wedding in Zermatt"],
  ])("createShootAction builds the title in %s", async (locale, expected) => {
    getLocale.mockResolvedValue(locale);
    const insert = fakeInsert();
    await createShootAction({ ...openShoot, title: "", locationCity: " Zermatt " });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ title: expected }));
  });

  it("createShootAction keeps a typed title", async () => {
    const insert = fakeInsert();
    await createShootAction({ ...openShoot, title: " Mein Shoot " });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ title: "Mein Shoot" }));
  });

  it("updateShootAction builds the title when emptied", async () => {
    const update = vi.fn();
    const chain = { eq: vi.fn(() => chain), select: vi.fn().mockResolvedValue({ data: [{ id: "s1" }], error: null }) };
    update.mockReturnValue(chain);
    createClient.mockResolvedValue({ from: vi.fn(() => ({ update })) });
    await updateShootAction("s1", { ...openShoot, title: "" });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ title: "Hochzeit in Zermatt" }));
  });
});

describe("new order notice", () => {
  function setup() {
    rateLimit.mockResolvedValue(true);
    getSessionUser.mockResolvedValue({ id: "client-1", email: "anna@example.ch" });
    getProfile.mockResolvedValue({ role: "client", display_name: "Anna Muster" });
    const insert = vi.fn(() => ({
      select: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "s1" }, error: null }) }),
    }));
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
  }

  it("schedules the notice after the response with the inserted data", async () => {
    setup();
    await expect(createShootAction({ ...openShoot, startTime: "17:30", budgetUnclear: false, budgetMinChf: 800, budgetMaxChf: 1200 })).resolves.toEqual({ ok: true, id: "s1" });
    expect(after).toHaveBeenCalledTimes(1);
    expect(sendNewShootNotice).toHaveBeenCalledWith({
      shootId: "s1",
      title: "Hochzeit in Zermatt",
      type: "wedding",
      discipline: "photo",
      city: "Zermatt",
      canton: "VS",
      shootDate: "2099-08-14",
      startTime: "17:30",
      durationHours: 10,
      budgetMin: 800,
      budgetMax: 1200,
      clientName: "Anna Muster",
      clientEmail: "anna@example.ch",
    });
  });

  it("passes null budgets for an open budget", async () => {
    setup();
    await createShootAction(openShoot);
    expect(sendNewShootNotice).toHaveBeenCalledWith(
      expect.objectContaining({ budgetMin: null, budgetMax: null })
    );
  });

  it("does not change the result when the notice throws", async () => {
    setup();
    sendNewShootNotice.mockRejectedValue(new Error("boom"));
    await expect(createShootAction(openShoot)).resolves.toEqual({ ok: true, id: "s1" });
  });
});

// A visitor who signed up with the email code has no password yet; the order
// waits until the password step cleared app_metadata.needs_password.
describe("needs_password", () => {
  it("createShootAction refuses while the flag is set, without inserting", async () => {
    rateLimit.mockResolvedValue(true);
    getSessionUser.mockResolvedValue({ id: "client-1", app_metadata: { needs_password: true } });
    getProfile.mockResolvedValue({ role: "client", display_name: "Anna" });
    const insert = vi.fn();
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
    await expect(createShootAction(openShoot)).resolves.toEqual({ ok: false, error: "needs_password" });
    expect(insert).not.toHaveBeenCalled();
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("createShootAction publishes once the flag is cleared", async () => {
    rateLimit.mockResolvedValue(true);
    getSessionUser.mockResolvedValue({ id: "client-1", app_metadata: { needs_password: false } });
    getProfile.mockResolvedValue({ role: "client", display_name: "Anna" });
    const insert = vi.fn(() => ({
      select: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "s1" }, error: null }) }),
    }));
    createClient.mockResolvedValue({ from: vi.fn(() => ({ insert })) });
    await expect(createShootAction(openShoot)).resolves.toEqual({ ok: true, id: "s1" });
  });
});

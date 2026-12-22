import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
const adminClient = { from: vi.fn(() => ({ insert })) };
const createAdminClient = vi.fn();
const rateLimit = vi.fn();
const getSessionUser = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => createAdminClient(),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...a: unknown[]) => rateLimit(...a),
}));
vi.mock("@/lib/auth", () => ({ getSessionUser: () => getSessionUser() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }),
}));

import { trackShootFormEvent } from "./shoot-form-tracking";

const visitId = "7f1c2a4e-9b3d-4c5e-8f6a-1234567890ab";

beforeEach(() => {
  vi.clearAllMocks();
  createAdminClient.mockReturnValue(adminClient);
  rateLimit.mockResolvedValue(true);
  getSessionUser.mockResolvedValue(null);
  insert.mockResolvedValue({ error: null });
});

describe("trackShootFormEvent", () => {
  it("inserts the row with signed_in taken from the session", async () => {
    getSessionUser.mockResolvedValue({ id: "u1" });
    await trackShootFormEvent({ visitId, event: "step_2", locale: "de" });
    expect(adminClient.from).toHaveBeenCalledWith("shoot_form_events");
    expect(insert).toHaveBeenCalledWith({
      visit_id: visitId,
      event: "step_2",
      signed_in: true,
      locale: "de",
    });
    expect(rateLimit).toHaveBeenCalledWith("sfe:1.2.3.4", 120, 3_600_000);
  });

  it("records signed_in false without a session", async () => {
    await trackShootFormEvent({ visitId, event: "step_1", locale: "en" });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ signed_in: false })
    );
  });

  it.each([
    ["non-uuid visitId", { visitId: "nope", event: "step_1", locale: "de" }],
    ["unknown event", { visitId, event: "hacked", locale: "de" }],
    ["unknown locale", { visitId, event: "step_1", locale: "xx" }],
  ])("does nothing for %s", async (_n, input) => {
    await trackShootFormEvent(input as never);
    expect(insert).not.toHaveBeenCalled();
  });

  it("does nothing when rate limited", async () => {
    rateLimit.mockResolvedValue(false);
    await trackShootFormEvent({ visitId, event: "step_1", locale: "de" });
    expect(insert).not.toHaveBeenCalled();
  });

  it("does nothing without an admin client", async () => {
    createAdminClient.mockReturnValue(null);
    await trackShootFormEvent({ visitId, event: "step_1", locale: "de" });
    expect(insert).not.toHaveBeenCalled();
  });

  it("never throws when the insert errors or throws", async () => {
    insert.mockResolvedValue({ error: { message: "boom" } });
    await expect(
      trackShootFormEvent({ visitId, event: "step_1", locale: "de" })
    ).resolves.toBeUndefined();
    insert.mockRejectedValue(new Error("down"));
    await expect(
      trackShootFormEvent({ visitId, event: "step_1", locale: "de" })
    ).resolves.toBeUndefined();
  });
});

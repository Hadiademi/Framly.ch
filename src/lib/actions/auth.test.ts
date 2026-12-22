import { beforeEach, describe, expect, it, vi } from "vitest";

// registerAction and updatePasswordAction. Verified against local GoTrue
// v2.200 (the production version) with email confirmations on: signUp never
// changes an existing unconfirmed account, so its first password would stay.
const { createClient, createAdminClient, rateLimit, getSessionUser, captureError } =
  vi.hoisted(() => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
    rateLimit: vi.fn(),
    getSessionUser: vi.fn(),
    captureError: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit }));
vi.mock("@/lib/auth", () => ({ getSessionUser }));
vi.mock("@/lib/observability", () => ({ captureError }));
vi.mock("@/i18n/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "de" }));

import { registerAction, updatePasswordAction } from "./auth";

const calls: string[] = [];
const auth = { signUp: vi.fn(), signOut: vi.fn(), updateUser: vi.fn() };
const admin = {
  rpc: vi.fn(),
  auth: { admin: { updateUserById: vi.fn() } },
};

type StateRow = { user_id: string; confirmed: boolean; needs_password: boolean };
const accountState = (row: StateRow | null) =>
  admin.rpc.mockResolvedValueOnce({ data: row ? [row] : [], error: null });

const input = {
  email: "anna@example.ch",
  password: "anna-password-1",
  displayName: "Anna Muster",
  role: "client",
  locale: "de",
  acceptTerms: true,
};

beforeEach(() => {
  vi.resetAllMocks(); // also drops leftover "once" answers
  calls.length = 0;
  rateLimit.mockResolvedValue(true);
  createClient.mockResolvedValue({ auth });
  createAdminClient.mockReturnValue(admin);
  getSessionUser.mockResolvedValue(null);
  admin.rpc.mockResolvedValue({ data: [], error: null });
  admin.auth.admin.updateUserById.mockImplementation(async () => {
    calls.push("updateUserById");
    return { data: { user: {} }, error: null };
  });
  auth.signUp.mockImplementation(async () => {
    calls.push("signUp");
    return { data: { user: { id: "u1", identities: [{}] }, session: null }, error: null };
  });
  auth.updateUser.mockImplementation(async () => {
    calls.push("updateUser");
    return { data: { user: {} }, error: null };
  });
});

describe("registerAction", () => {
  it("a new address registers with the typed password, nothing else touched", async () => {
    accountState(null);
    await expect(registerAction(input)).resolves.toEqual({ ok: true, session: false });
    expect(admin.rpc).toHaveBeenCalledWith("auth_email_account_state", {
      p_email: "anna@example.ch",
    });
    expect(auth.signUp.mock.calls[0][0]).toMatchObject({
      email: "anna@example.ch",
      password: "anna-password-1",
    });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("an unconfirmed account loses its earlier password before the new email goes out", async () => {
    accountState({ user_id: "u9", confirmed: false, needs_password: false });
    await expect(registerAction(input)).resolves.toEqual({ ok: true, session: false });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u9", {
      password: expect.any(String),
      app_metadata: { needs_password: true },
    });
    const { password } = admin.auth.admin.updateUserById.mock.calls[0][1];
    // Neither registrant's password: whoever confirms the email chooses one.
    expect(password).not.toBe(input.password);
    expect(password.length).toBeGreaterThanOrEqual(32);
    // The admin change deletes pending links, so it must come first.
    expect(calls).toEqual(["updateUserById", "signUp"]);
  });

  it("an unconfirmed account that is already secured stays as it is", async () => {
    // Replacing the password again would kill the link already in the inbox
    // while GoTrue's send interval may refuse a new one.
    accountState({ user_id: "u9", confirmed: false, needs_password: true });
    await registerAction(input);
    expect(calls).toEqual(["signUp"]);
  });

  // Between our lookup and signUp someone else signed up with the address:
  // GoTrue keeps their account and refuses a second email inside its interval.
  it("an account that appeared in the meantime is secured, then the email goes out", async () => {
    accountState(null);
    accountState({ user_id: "u9", confirmed: false, needs_password: false });
    auth.signUp.mockImplementationOnce(async () => {
      calls.push("signUp");
      return { data: { user: null, session: null }, error: { status: 429, code: "over_email_send_rate_limit" } };
    });
    await expect(registerAction(input)).resolves.toEqual({ ok: true, session: false });
    expect(calls).toEqual(["signUp", "updateUserById", "signUp"]);
  });

  it("a send limit on an already secured account is not retried", async () => {
    const secured = { user_id: "u9", confirmed: false, needs_password: true };
    accountState(secured);
    accountState(secured);
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 429, code: "over_email_send_rate_limit", message: "x" },
    });
    await expect(registerAction(input)).resolves.toEqual({ ok: false, error: "limit_reached" });
    expect(auth.signUp).toHaveBeenCalledTimes(1);
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("a confirmed account is never changed; the caller is told the email is taken", async () => {
    accountState({ user_id: "u9", confirmed: true, needs_password: false });
    auth.signUp.mockResolvedValueOnce({
      data: { user: { id: "x", identities: [] }, session: null },
      error: null,
    });
    await expect(registerAction(input)).resolves.toEqual({ ok: false, error: "email_taken" });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it.each([
    ["no admin client", () => createAdminClient.mockReturnValue(null)],
    [
      "the state lookup fails",
      () => admin.rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "anna@example.ch" } }),
    ],
    [
      "replacing the password fails",
      () => {
        accountState({ user_id: "u9", confirmed: false, needs_password: false });
        admin.auth.admin.updateUserById.mockResolvedValueOnce({
          data: { user: null },
          error: { status: 500, code: "unexpected_failure", message: "anna@example.ch" },
        });
      },
    ],
  ])("does not register when %s, and reports it without the address", async (_n, arrange) => {
    arrange();
    await expect(registerAction(input)).resolves.toEqual({ ok: false, error: "generic" });
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(captureError).toHaveBeenCalledTimes(1);
    const [error, context] = captureError.mock.calls[0];
    expect(`${error.message} ${JSON.stringify(context)}`).not.toContain("anna@example.ch");
  });

  it("the rate limit answers before any account lookup", async () => {
    rateLimit.mockResolvedValue(false);
    await expect(registerAction(input)).resolves.toEqual({ ok: false, error: "limit_reached" });
    expect(admin.rpc).not.toHaveBeenCalled();
  });
});

describe("updatePasswordAction", () => {
  const flagged = { id: "u1", app_metadata: { provider: "email", needs_password: true } };

  it("rejects a password outside the rule", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(updatePasswordAction({ password: "short" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("requires a session", async () => {
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({
      ok: false,
      error: "unauthorized",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("sets the password through the user's own session", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: { provider: "email" } });
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "new-password-1" });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("ends the random-password state only after the new password is set", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u1", {
      app_metadata: { needs_password: false },
    });
    expect(calls).toEqual(["updateUser", "updateUserById"]);
  });

  it("a refused password leaves the flag in place", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 422, code: "weak_password", message: "x" },
    });
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(captureError).not.toHaveBeenCalled(); // the user's to fix
  });

  it("an unexpected failure is reported and changes nothing", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500, code: "unexpected_failure", message: "x" },
    });
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(captureError).toHaveBeenCalledTimes(1);
  });

  it("the same password again finishes a retry whose flag update had failed", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 422, code: "same_password", message: "x" },
    });
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledTimes(1);
  });

  it("the same password is refused for an account without the flag", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: {} });
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 422, code: "same_password", message: "x" },
    });
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
  });

  it.each([
    ["the flag update fails", () =>
      admin.auth.admin.updateUserById.mockResolvedValueOnce({
        data: { user: null },
        error: { status: 500, code: "unexpected_failure", message: "x" },
      })],
    ["there is no admin client", () => createAdminClient.mockReturnValue(null)],
  ])("the password counts as changed even when %s (reported)", async (_n, arrange) => {
    getSessionUser.mockResolvedValue(flagged);
    arrange();
    await expect(updatePasswordAction({ password: "new-password-1" })).resolves.toEqual({ ok: true });
    expect(captureError).toHaveBeenCalledTimes(1);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "@/lib/legal";

// Order form without an account: the email code. Verified against local
// GoTrue v2.197 (task-5 report): a password change through the admin API
// deletes the code that was just sent and every session of the user, so the
// password and flag are set BEFORE the code is sent, and the initial password
// is set through the user's own session.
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
// Lets a test force the worst case of the random source (all zero bytes).
const { forcedBytes } = vi.hoisted(() => ({ forcedBytes: { current: null as Buffer | null } }));
vi.mock("node:crypto", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:crypto")>();
  return {
    ...real,
    randomBytes: (n: number) => forcedBytes.current ?? real.randomBytes(n),
  };
});
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }),
}));

import {
  clearPasswordFlag,
  sendShootCode,
  setInitialPassword,
  verifyShootCode,
} from "./shoot-account";

const calls: string[] = [];
const auth = {
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
};
let profileRow: unknown = null;
let profileError: unknown = null;
const maybeSingle = vi.fn(async () => ({ data: profileRow, error: profileError }));
// current_profile() through the user's own (just signed-in) session
const serverRpc = vi.fn();
// The own profile row (name), written through the user's session (RLS).
const profileUpdateEq = vi.fn();
const profileUpdate = vi.fn(() => ({ eq: profileUpdateEq }));
const serverFrom = vi.fn(() => ({ update: profileUpdate }));
const profileQuery = { select: vi.fn(() => profileQuery), eq: vi.fn(() => profileQuery), maybeSingle };
const admin = {
  rpc: vi.fn(),
  from: vi.fn(() => profileQuery),
  auth: { admin: { createUser: vi.fn(), updateUserById: vi.fn() } },
};

type StateRow = { user_id: string; confirmed: boolean; needs_password?: boolean };
function accountState(...rows: Array<StateRow | null>) {
  for (const row of rows)
    admin.rpc.mockResolvedValueOnce({
      data: row ? [{ needs_password: false, ...row }] : [],
      error: null,
    });
}

const input = {
  email: "  Anna@Example.CH ",
  displayName: "Anna Muster",
  acceptTerms: true,
  locale: "de",
};
const META = {
  role: "client",
  display_name: "Anna Muster",
  locale: "de",
  terms_version: TERMS_VERSION,
};

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  profileRow = null;
  profileError = null;
  forcedBytes.current = null;
  rateLimit.mockResolvedValue(true);
  createClient.mockResolvedValue({ auth, rpc: serverRpc, from: serverFrom });
  profileUpdateEq.mockImplementation(async () => {
    calls.push("profileUpdate");
    return { error: null };
  });
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://framly.ch");
  serverRpc.mockResolvedValue({ data: null, error: { message: "no session" } });
  createAdminClient.mockReturnValue(admin);
  getSessionUser.mockResolvedValue(null);
  admin.rpc.mockResolvedValue({ data: [], error: null });
  auth.signInWithOtp.mockImplementation(async () => {
    calls.push("signInWithOtp");
    return { data: {}, error: null };
  });
  auth.updateUser.mockImplementation(async () => {
    calls.push("updateUser");
    return { data: { user: {} }, error: null };
  });
  admin.auth.admin.createUser.mockImplementation(async () => {
    calls.push("createUser");
    return { data: { user: { id: "new-1" } }, error: null };
  });
  admin.auth.admin.updateUserById.mockImplementation(async () => {
    calls.push("updateUserById");
    return { data: { user: {} }, error: null };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sendShootCode", () => {
  it("rejects invalid input without any call", async () => {
    await expect(sendShootCode({ ...input, acceptTerms: false })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("answers a filled honeypot like a real send and does nothing", async () => {
    await expect(sendShootCode({ ...input, website: "http://spam.example" })).resolves.toEqual({
      ok: true,
    });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("sends the code to the normalised email with client metadata", async () => {
    accountState({ user_id: "u1", confirmed: true });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
    expect(admin.rpc).toHaveBeenCalledWith("auth_email_account_state", {
      p_email: "anna@example.ch",
    });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "anna@example.ch",
      options: {
        shouldCreateUser: true,
        data: META,
        emailRedirectTo: "https://framly.ch/de/shoots/new",
      },
    });
  });

  // The confirmation email also carries a link with the same one-time token.
  // Tapped in this browser, it must land on the order form (draft adopted,
  // password step), not on the site root.
  it("the link in the email leads back to the order form, in the form's language", async () => {
    accountState({ user_id: "u1", confirmed: true });
    await sendShootCode({ ...input, locale: "fr" });
    expect(auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe(
      "https://framly.ch/fr/shoots/new"
    );
  });

  it("new email: creates the account with a random password and the flag, then sends", async () => {
    accountState(null);
    await sendShootCode(input);
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: "anna@example.ch",
      password: expect.any(String),
      email_confirm: false,
      user_metadata: META,
      app_metadata: { needs_password: true },
    });
    const { password } = admin.auth.admin.createUser.mock.calls[0][0];
    expect(password.length).toBeGreaterThanOrEqual(32);
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(calls).toEqual(["createUser", "signInWithOtp"]);
  });

  it("unconfirmed email: replaces the password and sets the flag before sending", async () => {
    accountState({ user_id: "u9", confirmed: false });
    await sendShootCode(input);
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u9", {
      password: expect.any(String),
      app_metadata: { needs_password: true },
    });
    const { password } = admin.auth.admin.updateUserById.mock.calls[0][1];
    expect(password.length).toBeGreaterThanOrEqual(32);
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(calls).toEqual(["updateUserById", "signInWithOtp"]);
  });

  it("resend to an unconfirmed account that already has our password: no admin change", async () => {
    // Replacing the password again would delete the code already sent, and
    // GoTrue's per-user send interval may then refuse the new one.
    accountState({ user_id: "u9", confirmed: false, needs_password: true });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(calls).toEqual(["signInWithOtp"]);
  });

  it("random passwords contain lower, upper, digit and symbol (any password policy)", async () => {
    // Even when the random bytes give a single character class ("AAAA…").
    forcedBytes.current = Buffer.alloc(32);
    accountState(null, { user_id: "u9", confirmed: false });
    await sendShootCode(input);
    await sendShootCode(input);
    const created = admin.auth.admin.createUser.mock.calls[0][0].password as string;
    const replaced = admin.auth.admin.updateUserById.mock.calls[0][1].password as string;
    for (const pw of [created, replaced]) {
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/[0-9]/);
      expect(pw).toMatch(/[^A-Za-z0-9]/);
      expect(pw.length).toBeLessThanOrEqual(72);
    }
  });

  it("uses a fresh random password on every send", async () => {
    accountState({ user_id: "u9", confirmed: false }, { user_id: "u9", confirmed: false });
    await sendShootCode(input);
    await sendShootCode(input);
    const [a, b] = admin.auth.admin.updateUserById.mock.calls.map((c) => c[1].password);
    expect(a).not.toBe(b);
  });

  it("confirmed email: no admin change, just the code", async () => {
    accountState({ user_id: "u1", confirmed: true });
    await sendShootCode(input);
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
    expect(calls).toEqual(["signInWithOtp"]);
  });

  it("account created in the meantime: reads the state again and secures it", async () => {
    accountState(null, { user_id: "u7", confirmed: false });
    admin.auth.admin.createUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 422, code: "email_exists", message: "exists" },
    });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u7", {
      password: expect.any(String),
      app_metadata: { needs_password: true },
    });
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no admin client", () => createAdminClient.mockReturnValue(null)],
    ["the state lookup fails", () => admin.rpc.mockResolvedValueOnce({ data: null, error: { message: "x" } })],
    [
      "creating the account fails",
      () => {
        accountState(null);
        admin.auth.admin.createUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 500, message: "x" } });
      },
    ],
    [
      "replacing the password fails",
      () => {
        accountState({ user_id: "u9", confirmed: false });
        admin.auth.admin.updateUserById.mockResolvedValueOnce({ data: { user: null }, error: { status: 500, message: "x" } });
      },
    ],
  ])("never sends a code when %s, and gives no account hint", async (_n, arrange) => {
    arrange();
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it.each([
    ["otp-ip:1.2.3.4", 5, 3_600_000],
    ["otp-ip-day:1.2.3.4", 20, 86_400_000],
    ["otp-email:anna@example.ch", 5, 3_600_000],
  ])("limit %s (%i per %i ms) → limit_reached", async (key, limit, windowMs) => {
    rateLimit.mockImplementation(async (k: string) => k !== key);
    await expect(sendShootCode(input)).resolves.toEqual({ ok: false, error: "limit_reached" });
    expect(rateLimit).toHaveBeenCalledWith(key, limit, windowMs);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  it("maps a Supabase 429 to limit_reached", async () => {
    accountState({ user_id: "u1", confirmed: true });
    auth.signInWithOtp.mockResolvedValueOnce({
      data: {},
      error: { status: 429, code: "over_email_send_rate_limit", message: "x" },
    });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: false, error: "limit_reached" });
  });

  it("hides any other Supabase error behind ok", async () => {
    accountState({ user_id: "u1", confirmed: true });
    auth.signInWithOtp.mockResolvedValueOnce({
      data: {},
      error: { status: 422, code: "otp_disabled", message: "x" },
    });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
  });

  // GoTrue puts the address into some messages (email_address_invalid);
  // error reports go to the logs and Discord.
  it("reports a send error by code and status, never with its message", async () => {
    accountState({ user_id: "u1", confirmed: true });
    auth.signInWithOtp.mockResolvedValueOnce({
      data: {},
      error: {
        status: 400,
        code: "email_address_invalid",
        message: 'Email address "anna@example.ch" is invalid',
      },
    });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError.mock.calls[0][1]).toMatchObject({
      code: "email_address_invalid",
      status: 400,
    });
    expect(JSON.stringify(captureError.mock.calls)).not.toContain("anna@example.ch");
    expect(String(captureError.mock.calls[0][0])).not.toContain("anna@example.ch");
  });

  it("reports a failed account set-up by code and status, never with its message", async () => {
    accountState(null);
    admin.auth.admin.createUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500, code: "unexpected_failure", message: "anna@example.ch: db error" },
    });
    await expect(sendShootCode(input)).resolves.toEqual({ ok: true });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    expect(captureError.mock.calls[0][1]).toMatchObject({
      code: "unexpected_failure",
      status: 500,
    });
    expect(JSON.stringify(captureError.mock.calls)).not.toContain("anna@example.ch");
    expect(String(captureError.mock.calls[0][0])).not.toContain("anna@example.ch");
  });
});

describe("verifyShootCode", () => {
  const ok = (appMeta: Record<string, unknown>) =>
    auth.verifyOtp.mockResolvedValueOnce({
      data: { user: { id: "u1", app_metadata: appMeta }, session: {} },
      error: null,
    });

  it("rejects a code that is not 6 digits", async () => {
    await expect(verifyShootCode({ email: "a@b.ch", code: "12345" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it.each([
    ["otp-verify:anna@example.ch", 10, 900_000],
    ["otp-verify-ip:1.2.3.4", 30, 900_000],
  ])("limit %s (%i per %i ms) → limit_reached", async (key, limit, windowMs) => {
    rateLimit.mockImplementation(async (k: string) => k !== key);
    await expect(
      verifyShootCode({ email: " Anna@Example.ch", code: "123456" })
    ).resolves.toEqual({ ok: false, error: "limit_reached" });
    expect(rateLimit).toHaveBeenCalledWith(key, limit, windowMs);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("a wrong or expired code → invalid_code", async () => {
    auth.verifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { status: 403, code: "otp_expired", message: "x" },
    });
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: false,
      error: "invalid_code",
    });
  });

  it("a Supabase 429 → limit_reached", async () => {
    auth.verifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { status: 429, code: "over_request_rate_limit", message: "x" },
    });
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: false,
      error: "limit_reached",
    });
  });

  it("returns the role from profiles and the needs_password flag", async () => {
    ok({ provider: "email", needs_password: true });
    profileRow = { role: "client" };
    await expect(
      verifyShootCode({ email: " Anna@Example.CH", code: "012345" })
    ).resolves.toEqual({ ok: true, role: "client", needsPassword: true });
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: "anna@example.ch",
      token: "012345",
      type: "email",
    });
    expect(admin.from).toHaveBeenCalledWith("profiles");
    expect(profileQuery.eq).toHaveBeenCalledWith("id", "u1");
    expect(serverRpc).not.toHaveBeenCalled();
  });

  it("without an admin client, reads the role through the new session", async () => {
    ok({});
    createAdminClient.mockReturnValue(null);
    serverRpc.mockResolvedValueOnce({ data: { id: "u1", role: "photographer" }, error: null });
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: true,
      role: "photographer",
      needsPassword: false,
    });
    expect(serverRpc).toHaveBeenCalledWith("current_profile");
  });

  it("when the admin profile read fails, reads the role through the new session", async () => {
    ok({ needs_password: true });
    profileError = { message: "boom" };
    serverRpc.mockResolvedValueOnce({ data: { id: "u1", role: "photographer" }, error: null });
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: true,
      role: "photographer",
      needsPassword: true,
    });
  });

  it("never guesses the role: both reads fail → generic", async () => {
    ok({});
    createAdminClient.mockReturnValue(null);
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
  });

  it("a missing profile row is not guessed either", async () => {
    ok({});
    profileRow = null;
    serverRpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
  });

  it("a photographer without the flag", async () => {
    ok({ provider: "email" });
    profileRow = { role: "photographer" };
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toEqual({
      ok: true,
      role: "photographer",
      needsPassword: false,
    });
  });

  it("only a literal true counts as the flag", async () => {
    ok({ needs_password: "true" });
    profileRow = { role: "client" };
    await expect(verifyShootCode({ email: "a@b.ch", code: "123456" })).resolves.toMatchObject({
      needsPassword: false,
    });
  });
});

describe("setInitialPassword", () => {
  const flagged = { id: "u1", app_metadata: { provider: "email", needs_password: true } };

  it("rejects a short password", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(setInitialPassword({ password: "1234567" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
  });

  it("requires a session", async () => {
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({
      ok: false,
      error: "unauthorized",
    });
  });

  it("refuses users without the flag", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: { provider: "email" } });
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("sets the password through the user's own session, then clears the flag", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "password123" });
    // An admin password change would end the session the user just got.
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u1", {
      app_metadata: { needs_password: false },
    });
    expect(calls).toEqual(["updateUser", "updateUserById"]);
  });

  it("keeps the flag when the password could not be set", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500, code: "unexpected_failure", message: "x" },
    });
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("a password Supabase finds too weak → invalid_input, flag kept", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 422, code: "weak_password", message: "x" },
    });
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("a retry with the same password still clears the flag", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 422, code: "same_password", message: "x" },
    });
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u1", {
      app_metadata: { needs_password: false },
    });
  });

  it("fails without touching the password when there is no admin client", async () => {
    getSessionUser.mockResolvedValue(flagged);
    createAdminClient.mockReturnValue(null);
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("reports a failed flag update", async () => {
    getSessionUser.mockResolvedValue(flagged);
    admin.auth.admin.updateUserById.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500, message: "x" },
    });
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({
      ok: false,
      error: "generic",
    });
  });
});

// The name typed on the account step can change after the first code: later
// sends do not touch the account (GoTrue ignores `data` for an existing
// user), so the password step carries the current name.
describe("setInitialPassword: the name", () => {
  const flagged = { id: "u1", app_metadata: { provider: "email", needs_password: true } };

  it("saves the current name on the user's own profile after the password", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(
      setInitialPassword({ password: "password123", displayName: "  Anna Neu  " })
    ).resolves.toEqual({ ok: true });
    expect(serverFrom).toHaveBeenCalledWith("profiles");
    expect(profileUpdate).toHaveBeenCalledWith({ display_name: "Anna Neu" });
    expect(profileUpdateEq).toHaveBeenCalledWith("id", "u1");
    expect(calls).toEqual(["updateUser", "updateUserById", "profileUpdate"]);
  });

  it("validates the name like the account step", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(setInitialPassword({ password: "password123", displayName: "A" })).resolves.toEqual(
      { ok: false, error: "invalid_input" }
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("without a name (e.g. after a reload) the profile is left alone", async () => {
    getSessionUser.mockResolvedValue(flagged);
    await expect(setInitialPassword({ password: "password123" })).resolves.toEqual({ ok: true });
    expect(profileUpdate).not.toHaveBeenCalled();
  });

  it("a failed name update does not undo the password: ok, and reported", async () => {
    getSessionUser.mockResolvedValue(flagged);
    profileUpdateEq.mockResolvedValueOnce({ error: { code: "42501", message: "denied" } });
    await expect(
      setInitialPassword({ password: "password123", displayName: "Anna Neu" })
    ).resolves.toEqual({ ok: true });
    expect(captureError).toHaveBeenCalled();
  });

  it("never writes the name when the password failed", async () => {
    getSessionUser.mockResolvedValue(flagged);
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500, code: "unexpected_failure", message: "x" },
    });
    await setInitialPassword({ password: "password123", displayName: "Anna Neu" });
    expect(profileUpdate).not.toHaveBeenCalled();
  });
});

// Every password the user chooses (reset link, profile settings) ends the
// "random password" state, so /auth/confirm stops asking for one.
describe("clearPasswordFlag", () => {
  it("requires a session", async () => {
    await expect(clearPasswordFlag()).resolves.toEqual({ ok: false, error: "unauthorized" });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("does nothing for an account without the flag", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: { provider: "email" } });
    await expect(clearPasswordFlag()).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("clears the flag of the signed-in user only, app_metadata only (sessions stay)", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: { needs_password: true } });
    await expect(clearPasswordFlag()).resolves.toEqual({ ok: true });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u1", {
      app_metadata: { needs_password: false },
    });
  });

  it("reports a failed update", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: { needs_password: true } });
    admin.auth.admin.updateUserById.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500, code: "unexpected_failure", message: "x" },
    });
    await expect(clearPasswordFlag()).resolves.toEqual({ ok: false, error: "generic" });
    expect(captureError).toHaveBeenCalled();
  });

  it("without an admin client: generic", async () => {
    getSessionUser.mockResolvedValue({ id: "u1", app_metadata: { needs_password: true } });
    createAdminClient.mockReturnValue(null);
    await expect(clearPasswordFlag()).resolves.toEqual({ ok: false, error: "generic" });
  });
});

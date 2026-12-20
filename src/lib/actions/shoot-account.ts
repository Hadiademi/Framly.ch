"use server";

import { randomBytes } from "node:crypto";
import { getSessionUser } from "@/lib/auth";
import { TERMS_VERSION } from "@/lib/legal";
import { captureError } from "@/lib/observability";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestIp } from "@/lib/request-ip";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  initialPasswordSchema,
  sendShootCodeSchema,
  verifyShootCodeSchema,
} from "@/lib/validation/shoot-account";

// Order form without an account: the visitor signs up at the end with a
// 6-digit email code.
//
// "New account" = at send time the email has no account or only an
// unconfirmed one. Such an account gets a random password and
// app_metadata.needs_password, so a password someone else set through an
// unconfirmed /register signup can never log in; the visitor then sets their
// own password (setInitialPassword) before publishing.
//
// Two GoTrue facts decide the order (verified locally on v2.197, both with
// email confirmations on and off; see the task-5 report):
//  • an admin password change deletes the user's pending one-time tokens, so
//    the password is replaced BEFORE the code is sent, never after;
//  • an admin password change also deletes every session of the user, so
//    the initial password is set through the user's own session.

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;
type AccountState = {
  user_id: string;
  confirmed: boolean;
  needs_password: boolean;
} | null;

const HOUR = 3_600_000;
const DAY = 86_400_000;
const QUARTER_HOUR = 900_000;

/**
 * Never shown to anyone. The fixed suffix covers every character class, so
 * the password passes any Supabase password policy (production settings may
 * be stricter than local) whatever the random part happens to contain.
 */
function randomPassword(): string {
  return `${randomBytes(32).toString("base64url")}aA1!`; // 47 chars
}

async function accountState(admin: Admin, email: string): Promise<AccountState> {
  const { data, error } = await admin.rpc("auth_email_account_state", {
    p_email: email,
  });
  if (error) throw error;
  return data?.[0] ?? null;
}

/**
 * Make sure a new or unconfirmed account carries a random password and the
 * needs_password flag before any code exists for it. Throws when that could
 * not be done; the caller then sends no code.
 */
async function secureNewAccount(
  admin: Admin,
  email: string,
  meta: Record<string, string>
): Promise<void> {
  let state = await accountState(admin, email);
  if (!state) {
    const { error } = await admin.auth.admin.createUser({
      email,
      password: randomPassword(),
      email_confirm: false,
      user_metadata: meta,
      app_metadata: { needs_password: true },
    });
    if (!error) return;
    if (error.code !== "email_exists") throw error;
    // Registered between the lookup and the insert: treat it like any
    // existing account.
    state = await accountState(admin, email);
    if (!state) throw error;
  }
  if (state.confirmed) return;
  // Already ours (a resend): replacing the password again would delete the
  // code that is already in the visitor's inbox and reset GoTrue's per-user
  // send interval. Skipping it keeps that code valid; a resend inside the
  // interval then gets GoTrue's 429 (limit_reached) instead of a new code.
  if (state.needs_password) return;
  const { error } = await admin.auth.admin.updateUserById(state.user_id, {
    password: randomPassword(),
    app_metadata: { needs_password: true },
  });
  if (error) throw error;
}

export type SendShootCodeResult =
  | { ok: true }
  | { ok: false; error: "invalid_input" | "limit_reached" };

/**
 * Send the 6-digit code. New, existing and honeypot cases all answer
 * `{ ok: true }`, so the answer never tells whether an account exists.
 */
export async function sendShootCode(raw: unknown): Promise<SendShootCodeResult> {
  const parsed = sendShootCodeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { email, displayName, website, locale } = parsed.data;
  if (website && website.trim() !== "") return { ok: true };

  const ip = await getRequestIp();
  if (
    !(await rateLimit(`otp-ip:${ip}`, 5, HOUR)) ||
    !(await rateLimit(`otp-ip-day:${ip}`, 20, DAY)) ||
    !(await rateLimit(`otp-email:${email}`, 5, HOUR))
  )
    return { ok: false, error: "limit_reached" };

  const meta = {
    role: "client",
    display_name: displayName,
    locale,
    terms_version: TERMS_VERSION,
  };

  const admin = createAdminClient();
  try {
    if (!admin) throw new Error("service role not configured");
    await secureNewAccount(admin, email, meta);
  } catch (err) {
    captureError(err, { scope: "shoot-account.send" });
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // For an existing account GoTrue ignores `data`: role and name stay.
    options: { shouldCreateUser: true, data: meta },
  });
  if (error) {
    if (error.status === 429) return { ok: false, error: "limit_reached" };
    captureError(error, { scope: "shoot-account.send", status: error.status });
  }
  return { ok: true };
}

export type VerifyShootCodeResult =
  | { ok: true; role: "client" | "photographer"; needsPassword: boolean }
  | { ok: false; error: "invalid_input" | "limit_reached" | "invalid_code" | "generic" };

/** Check the code; on success the visitor is signed in (session cookies). */
export async function verifyShootCode(raw: unknown): Promise<VerifyShootCodeResult> {
  const parsed = verifyShootCodeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { email, code } = parsed.data;

  const ip = await getRequestIp();
  if (
    !(await rateLimit(`otp-verify:${email}`, 10, QUARTER_HOUR)) ||
    !(await rateLimit(`otp-verify-ip:${ip}`, 30, QUARTER_HOUR))
  )
    return { ok: false, error: "limit_reached" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: "email",
  });
  if (error || !data.user) {
    if (error?.status === 429) return { ok: false, error: "limit_reached" };
    return { ok: false, error: "invalid_code" };
  }

  // The role picks the next screen (password step, publish or the
  // photographer message), so it is never guessed: service role first, then
  // the visitor's own session (signed in by verifyOtp above).
  let role: string | null = null;
  const admin = createAdminClient();
  if (admin) {
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!profileError) role = profile?.role ?? null;
  }
  if (!role) {
    const { data: own } = await supabase.rpc("current_profile");
    role = own?.role ?? null;
  }
  if (role !== "client" && role !== "photographer") {
    captureError(new Error("role unreadable after verify"), { scope: "shoot-account.verify" });
    return { ok: false, error: "generic" };
  }
  return {
    ok: true,
    role,
    needsPassword: data.user.app_metadata?.needs_password === true,
  };
}

export type SetInitialPasswordResult =
  | { ok: true }
  | { ok: false; error: "invalid_input" | "unauthorized" | "forbidden" | "generic" };

/** First password of an account created through the email code. */
export async function setInitialPassword(raw: unknown): Promise<SetInitialPasswordResult> {
  const parsed = initialPasswordSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };
  if (user.app_metadata?.needs_password !== true)
    return { ok: false, error: "forbidden" };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "generic" };

  // Through the user's own session: GoTrue keeps this session and ends the
  // others. "same_password" = a retry after the flag update below failed.
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error && error.code !== "same_password") {
    if (error.code === "weak_password") return { ok: false, error: "invalid_input" };
    captureError(error, { scope: "shoot-account.password", status: error.status });
    return { ok: false, error: "generic" };
  }

  // app_metadata only: the admin API merges keys and, without a password,
  // leaves the sessions alone.
  const { error: flagError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { needs_password: false },
  });
  if (flagError) {
    captureError(flagError, { scope: "shoot-account.password-flag" });
    return { ok: false, error: "generic" };
  }
  return { ok: true };
}

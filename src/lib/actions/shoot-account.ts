"use server";

import {
  accountState,
  type Admin,
  endRandomPasswordState,
  randomPassword,
  reportAccountFailure,
  secureUnconfirmedAccount,
} from "@/lib/account-password";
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
// app_metadata.needs_password (see account-password.ts); the visitor then
// sets their own password (setInitialPassword) before publishing. The order
// matters: the password is replaced BEFORE the code is sent, and the initial
// password is set through the user's own session.

const HOUR = 3_600_000;
const DAY = 86_400_000;
const QUARTER_HOUR = 900_000;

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
  // On a resend to an account that is already ours nothing changes: the code
  // in the visitor's inbox stays valid, and a resend inside GoTrue's interval
  // gets its 429 (limit_reached).
  await secureUnconfirmedAccount(admin, state);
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
  if (!admin) {
    reportAccountFailure("shoot-account.send", { code: "service_role_missing" });
    return { ok: true };
  }
  try {
    await secureNewAccount(admin, email, meta);
  } catch (err) {
    reportAccountFailure("shoot-account.send", err);
    return { ok: true };
  }

  // The confirmation email also has a link carrying the same one-time token
  // as the code. Tapped in this browser it lands back on the form, which
  // adopts the draft and asks for the password (the site root otherwise).
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      // For an existing account GoTrue ignores `data`: role and name stay.
      data: meta,
      emailRedirectTo: `${site}/${locale}/shoots/new`,
    },
  });
  if (error) {
    if (error.status === 429) return { ok: false, error: "limit_reached" };
    reportAccountFailure("shoot-account.send", error);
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
    reportAccountFailure("shoot-account.password", error);
    return { ok: false, error: "generic" };
  }

  if (!(await endRandomPasswordState(admin, user.id, "shoot-account.password-flag")))
    return { ok: false, error: "generic" };

  // The name as last typed (a correction after the first code never reached
  // the account). Own row, RLS-allowed; best effort: the password is set.
  const { displayName } = parsed.data;
  if (displayName) {
    const { error: nameError } = await supabase
      .from("profiles")
      .update({ display_name: displayName })
      .eq("id", user.id);
    if (nameError) reportAccountFailure("shoot-account.password-name", nameError);
  }
  return { ok: true };
}

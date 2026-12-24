"use server";

import {
  accountState,
  endRandomPasswordState,
  reportAccountFailure,
  secureUnconfirmedAccount,
} from "@/lib/account-password";
import { dbError } from "@/lib/action-error";
import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";
import { getSessionUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import { TERMS_VERSION } from "@/lib/legal";
import { rateLimit } from "@/lib/rate-limit";

type ActionResult = { ok: true } | { ok: false; error: string };

export type RegisterResult =
  | { ok: true; session: boolean }
  | { ok: false; error: string };

export async function registerAction(raw: unknown): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { email, password, displayName, role, locale } = parsed.data;
  // 5/hour per email — registration is otherwise unlimited and cheap to script.
  if (!(await rateLimit(`register:${email}`, 5, 3_600_000)))
    return { ok: false, error: "limit_reached" };

  // Registering again with an address nobody confirmed yet: signUp keeps the
  // first password, whoever typed it. Take it away first, so the person who
  // opens the email chooses the password (/auth/confirm sends them there).
  // Without this check there is no registration.
  const admin = createAdminClient();
  if (!admin) {
    reportAccountFailure("auth.register", { code: "service_role_missing" });
    return { ok: false, error: "generic" };
  }
  const secure = async () => {
    const state = await accountState(admin, email);
    return state ? secureUnconfirmedAccount(admin, state) : false;
  };
  const supabase = await createClient();
  const signUp = () =>
    supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName, role, locale, terms_version: TERMS_VERSION },
      },
    });

  let result;
  try {
    await secure();
    result = await signUp();
    // Refused by GoTrue's send interval: the address may have been signed up
    // by someone else since the check above. Check again, once.
    if (result.error?.status === 429 && (await secure())) result = await signUp();
  } catch (err) {
    reportAccountFailure("auth.register", err);
    return { ok: false, error: "generic" };
  }
  const { data, error } = result;
  if (error) {
    // "user already registered" is the most common register dead-end — name it.
    const code = (error as { code?: string }).code;
    if (code === "user_already_exists")
      return { ok: false, error: "email_taken" };
    // An email went out moments ago (its link still works), or the project's
    // hourly email limit is reached.
    if (error.status === 429) {
      reportAccountFailure("auth.register", error);
      return { ok: false, error: "limit_reached" };
    }
    return { ok: false, error: dbError(error, "auth") };
  }
  // Hosted Supabase with confirmations + enumeration protection does NOT
  // error on a duplicate email: it returns 200 with an obfuscated user whose
  // identities array is EMPTY (and sends no email). Without this check the
  // duplicate registrant is told "check your inbox" and waits forever. The
  // register UX already names email_taken deliberately, so surfacing it here
  // is consistent with the error-code branch above.
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    return { ok: false, error: "email_taken" };
  }
  // When local confirmations are disabled, signUp returns a live session and
  // would auto-log-in the user. We instead send them to the login page, so the
  // session is torn down here before returning.
  const hadSession = !!data.session;
  if (hadSession) await supabase.auth.signOut();
  return { ok: true, session: hadSession };
}

export async function loginAction(raw: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  // 10 attempts / 15 min per email — slows down credential-stuffing without
  // punishing a normal user who mistypes their password once or twice.
  if (!(await rateLimit(`login:${parsed.data.email}`, 10, 900_000)))
    return { ok: false, error: "limit_reached" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Map the common auth dead-ends to clear messages instead of "generic".
    const code = (error as { code?: string }).code;
    if (code === "invalid_credentials")
      return { ok: false, error: "invalid_credentials" };
    if (code === "email_not_confirmed")
      return { ok: false, error: "email_not_confirmed" };
    return { ok: false, error: dbError(error, "auth") };
  }
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  // This device only: signing out on the phone must not end the work on the
  // computer. A new password still ends every session.
  await supabase.auth.signOut({ scope: "local" });
  const locale = await getLocale();
  redirect({ href: "/", locale });
}

/**
 * Request a password-reset email. Server action (rather than the previous
 * direct client-side `resetPasswordForEmail` call) so the rate limit below can
 * actually be enforced — a client-only call cannot be trusted to throttle
 * itself. Always resolves `{ ok: true }` on a normal request so the response
 * never reveals whether an account exists for the given email; only the
 * limit-exceeded case returns an error, which does not leak that signal
 * either (it fires the same way regardless of whether the email is
 * registered).
 */
export async function forgotPasswordAction(
  raw: unknown
): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { email } = parsed.data;
  // 5/hour per email — matches register; a reset-email bomb is otherwise free.
  if (!(await rateLimit(`pwreset:${email}`, 5, 3_600_000)))
    return { ok: false, error: "limit_reached" };

  const locale = await getLocale();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  // Becomes {{ .RedirectTo }} in the email template. Prod templates link to
  // /auth/confirm (token_hash + verifyOtp — works from any device/webview)
  // and forward this as `next`; the local default template still routes via
  // the PKCE callback, which this URL also survives as a plain destination.
  const redirectTo = `${siteUrl}/${locale}/reset-password`;
  const supabase = await createClient();
  // Ignore the result to avoid leaking whether an account exists.
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  return { ok: true };
}

/**
 * Set a new password for the signed-in user (reset link, profile settings).
 * Through the user's own session: GoTrue keeps this session and ends the
 * others. An account with a random password (needs_password) leaves that state
 * here and in the order form's setInitialPassword only, so never without a
 * password of the user's own.
 */
export async function updatePasswordAction(raw: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };
  const randomState = user.app_metadata?.needs_password === true;

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  // "same_password" in the random state = a retry after the flag update below
  // had failed: the password is already the user's own.
  if (error && !(randomState && error.code === "same_password")) {
    // Refusals of the typed password are the user's to fix, not an incident.
    if (error.code !== "same_password" && error.code !== "weak_password")
      reportAccountFailure("auth.password", error);
    return { ok: false, error: "generic" };
  }

  // Best effort (and reported): the password is set either way.
  if (randomState) {
    const admin = createAdminClient();
    if (admin) await endRandomPasswordState(admin, user.id, "auth.password-flag");
    else reportAccountFailure("auth.password-flag", { code: "service_role_missing" });
  }
  return { ok: true };
}

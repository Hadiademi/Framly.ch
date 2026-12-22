import "server-only";
import { randomBytes } from "node:crypto";
import { captureError } from "@/lib/observability";
import type { createAdminClient } from "@/lib/supabase/admin";

// The "random password" state of an account, shared by the order form
// (shoot-account.ts) and /register (auth.ts).
//
// A password is only worth something once the person who set it has shown that
// the email address is theirs. An account that is still unconfirmed when
// someone starts again with the same address therefore gets a random password
// and app_metadata.needs_password; whoever confirms the email then chooses
// the real one (order form password step, or /reset-password via
// /auth/confirm). app_metadata cannot be changed by the user.
//
// GoTrue facts behind this (checked locally on v2.200, the production
// version, with email confirmations on):
//  • signUp and the email code leave an existing unconfirmed account as it
//    is, including its password;
//  • an admin password change deletes the pending links and codes and resets
//    the per-user send interval, so it must come BEFORE the next email;
//  • an admin password change also ends every session of the user.

export type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export type AccountState = {
  user_id: string;
  confirmed: boolean;
  needs_password: boolean;
} | null;

/**
 * Never shown to anyone. The fixed suffix covers every character class, so
 * the password passes any Supabase password policy (production settings may
 * be stricter than local) whatever the random part happens to contain.
 */
export function randomPassword(): string {
  return `${randomBytes(32).toString("base64url")}aA1!`; // 47 chars
}

/**
 * Reports a GoTrue / PostgREST failure by code and status only: GoTrue puts
 * the address into some messages (email_address_invalid), and reports go to
 * the logs and Discord.
 */
export function reportAccountFailure(scope: string, error: unknown): void {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  const safeCode = typeof code === "string" ? code : undefined;
  const safeStatus = typeof status === "number" ? status : undefined;
  captureError(new Error(`${scope} failed${safeCode ? ` (${safeCode})` : ""}`), {
    scope,
    code: safeCode,
    status: safeStatus,
  });
}

/** Whether the email has an account, and in which state. Throws on failure. */
export async function accountState(admin: Admin, email: string): Promise<AccountState> {
  const { data, error } = await admin.rpc("auth_email_account_state", {
    p_email: email,
  });
  if (error) throw error;
  return data?.[0] ?? null;
}

/**
 * Take the password away from an account nobody has confirmed yet. Does
 * nothing for a confirmed account, and nothing for one already in this state:
 * replacing the password again would delete the link or code already in the
 * inbox. True when it replaced the password. Throws when that could not be
 * done; the caller then sends no email.
 */
export async function secureUnconfirmedAccount(
  admin: Admin,
  state: NonNullable<AccountState>
): Promise<boolean> {
  if (state.confirmed || state.needs_password) return false;
  const { error } = await admin.auth.admin.updateUserById(state.user_id, {
    password: randomPassword(),
    app_metadata: { needs_password: true },
  });
  if (error) throw error;
  return true;
}

/**
 * Ends the "random password" state, after the user set their own password.
 * app_metadata only: the admin API merges keys and, without a password,
 * leaves the sessions alone. False (and reported) when it failed.
 */
export async function endRandomPasswordState(
  admin: Admin,
  userId: string,
  scope: string
): Promise<boolean> {
  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { needs_password: false },
  });
  if (error) reportAccountFailure(scope, error);
  return !error;
}

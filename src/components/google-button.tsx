"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8a12 12 0 1 1 0-24c3.1 0 5.9 1.2 8 3.1l5.7-5.7A20 20 0 1 0 24 44c11 0 20-9 20-20 0-1.3-.1-2.3-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7A20 20 0 0 0 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C39.9 35.9 44 30.5 44 24c0-1.3-.1-2.3-.4-3.5z"
      />
    </svg>
  );
}

/**
 * Whether Google sign-in is configured. NEXT_PUBLIC_ so both server pages and
 * client forms can gate on it (inlined at build time). Until the OAuth client
 * exists in Google Cloud AND the Supabase provider is enabled, the button must
 * not render at all — a visible button whose click dies silently (provider
 * returns 400, `busy` just resets) reads as "the site is broken".
 */
export const GOOGLE_AUTH_ENABLED =
  process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

type GoogleRole = "client" | "photographer";

/** The longest the save before Google may hold up the sign-in. */
export const SAVE_BEFORE_GOOGLE_MS = 2_000;

/**
 * Leaves for Google sign-in. `beforeRedirect` runs (and is awaited, up to
 * about 2 s) first, so whatever must survive the round trip is stored before
 * the page goes away; a failure or a stall there (IndexedDB can hang in
 * WebKit) never blocks the sign-in. `next` is where the callback sends the
 * user afterwards (kept on-origin by the callback). True when the redirect
 * started.
 */
export async function continueWithGoogle({
  origin,
  locale,
  role,
  next,
  beforeRedirect,
  signIn,
}: {
  origin: string;
  locale: string;
  role?: GoogleRole;
  next?: string;
  beforeRedirect?: () => Promise<unknown> | void;
  signIn: (redirectTo: string) => Promise<{ error: unknown }>;
}): Promise<boolean> {
  if (beforeRedirect) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        (async () => beforeRedirect())(),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, SAVE_BEFORE_GOOGLE_MS);
        }),
      ]);
    } catch {
      // Saving is best effort; the sign-in still goes ahead.
    } finally {
      clearTimeout(timer);
    }
  }
  const params = new URLSearchParams({ locale });
  if (role) params.set("role", role);
  if (next) params.set("next", next);
  try {
    const { error } = await signIn(`${origin}/auth/callback?${params.toString()}`);
    return !error;
  } catch {
    // Offline or blocked: the button becomes usable again.
    return false;
  }
}

/**
 * "Continue with Google". On the register page a `role` is passed so a brand
 * new OAuth user is created with the role they chose; on the login page no role
 * is needed (existing users keep theirs). The order form passes `next` to come
 * back to the form, and `onBeforeRedirect` to save the draft first.
 */
export function GoogleButton({
  role,
  next,
  onBeforeRedirect,
}: {
  role?: GoogleRole;
  next?: string;
  onBeforeRedirect?: () => Promise<unknown> | void;
}) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    setBusy(true);
    const supabase = createClient();
    const started = await continueWithGoogle({
      origin: window.location.origin,
      locale,
      role,
      next,
      beforeRedirect: onBeforeRedirect,
      signIn: (redirectTo) =>
        supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } }),
    });
    if (!started) setBusy(false);
  }

  return (
    <button
      type="button"
      data-testid="google-signin"
      onClick={onClick}
      disabled={busy}
      className="press flex w-full items-center justify-center gap-2.5 border border-line bg-paper py-3 text-[14px] font-medium text-ink transition-colors hover:border-ink disabled:opacity-50"
    >
      <GoogleGlyph />
      {t("continueWithGoogle")}
    </button>
  );
}

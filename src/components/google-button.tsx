"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
      <path d="M24 20v8h11.3a12 12 0 1 1-3.3-12.9l5.7-5.7A20 20 0 1 0 43.6 20.5L43.5 20z" />
    </svg>
  );
}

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
 * On the register page a `role` is passed ("continue with Google"), so a brand
 * new OAuth user is created with the role they chose; on the login page no role
 * is needed ("sign in", existing users keep theirs). The order form passes `next` to come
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
    const started = await continueWithGoogle({
      origin: window.location.origin,
      locale,
      role,
      next,
      beforeRedirect: onBeforeRedirect,
      signIn: async (redirectTo) => {
        // Only loaded for those who use it.
        const { createClient } = await import("@/lib/supabase/client");
        return createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
      },
    });
    if (!started) setBusy(false);
  }

  return (
    <Button
      variant="secondary"
      size="lg"
      type="button"
      data-testid="google-signin"
      onClick={onClick}
      disabled={busy}
      className="w-full"
    >
      <GoogleGlyph />
      {t(role ? "continueWithGoogle" : "signInWithGoogle")}
    </Button>
  );
}

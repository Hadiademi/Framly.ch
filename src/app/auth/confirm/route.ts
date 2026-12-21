import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeLocale, safeRedirectTarget } from "@/lib/safe-redirect";
import { flashForOtpType, withFlash } from "@/lib/flash";
import { routing } from "@/i18n/routing";

/**
 * Email-link confirmation via token_hash + verifyOtp — the SSR-safe flow for
 * links opened ANYWHERE (Gmail app webview, another browser, another device).
 *
 * The previous flow sent email links through /auth/callback's PKCE code
 * exchange, which only succeeds in the browser that initiated the request
 * (the code_verifier lives in ITS cookies). A password reset requested on the
 * laptop but opened on the phone landed on /login with no session and no
 * explanation. The prod auth-email templates now link here with
 * {{ .TokenHash }}, which verifyOtp validates server-side with no dependency
 * on prior cookies.
 *
 * `next` comes from the email template's {{ .RedirectTo }} and is only
 * followed when it stays on this origin (open-redirect guard).
 */
/** The order form, which has its own password step. */
const ORDER_FORM = new RegExp(`^/(${routing.locales.join("|")})/shoots/new/?$`);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // The inline origin check that used to live here now lives in
  // safe-redirect.ts, shared with /auth/callback (which was missing it).
  // Behaviour is unchanged; `locale` is additionally narrowed to a served one.
  const locale = safeLocale(searchParams.get("locale"));
  const target = safeRedirectTarget(
    searchParams.get("next"),
    origin,
    `/${locale}/home`
  );

  if (token_hash && type) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) {
      // An account the order form created at its email code still has our
      // random password (app_metadata.needs_password). Someone who left the
      // form at the code and later signed up on /register confirms here, but
      // the password typed there never reached the account (GoTrue keeps an
      // existing unconfirmed user as it is): choose one now. The order form
      // asks for it itself, so a link back to the form goes there.
      if (
        data.user?.app_metadata?.needs_password === true &&
        !ORDER_FORM.test(target.pathname)
      ) {
        const userLocale = safeLocale(
          searchParams.get("locale") ?? String(data.user.user_metadata?.locale ?? "")
        );
        return NextResponse.redirect(new URL(`/${userLocale}/reset-password`, origin));
      }
      // A confirmed address gets a "welcome" toast where the user lands.
      const flash = flashForOtpType(type);
      return NextResponse.redirect(flash ? withFlash(target, flash) : target);
    }
  }

  // Expired or already-used link: land the user somewhere they can ACT —
  // recovery goes back to the request-a-link form, everything else to login —
  // with a banner explaining what happened (?error=expired).
  const fallback =
    type === "recovery"
      ? `/${locale}/forgot-password?error=expired`
      : `/${locale}/login?error=expired`;
  return NextResponse.redirect(new URL(fallback, origin));
}

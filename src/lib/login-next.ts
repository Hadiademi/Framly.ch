import { routing } from "@/i18n/routing";
import { safeRedirectTarget } from "@/lib/safe-redirect";

/** Only there to resolve a path against; nothing is ever sent to it. */
const ANY_ORIGIN = "https://framly.invalid";

/** Where signing in leads anyway, or what would lead around in a circle. */
const POINTLESS = ["/", "/home", "/login", "/register", "/forgot-password", "/reset-password"];

/**
 * The sign-in page that goes on to `path` ("/shoots/1", without a locale)
 * afterwards: for links in e-mails and for pages that need an account.
 */
export function loginHref(path: string): string {
  return `/login?${new URLSearchParams({ next: path })}`;
}

/**
 * What the address says about where to go after signing in, as a path of this
 * app without its locale. Null when it names nothing, or anything outside.
 */
export function readNext(raw: string | string[] | null | undefined): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/")) return null;
  const { pathname, search, hash } = safeRedirectTarget(raw, ANY_ORIGIN, "/");
  const [, first, ...rest] = pathname.split("/");
  const path = (routing.locales as readonly string[]).includes(first)
    ? `/${rest.join("/")}`
    : pathname;
  // "/de//elsewhere.ch" would be somebody else's address once "/de" is gone.
  if (path.startsWith("//") || POINTLESS.includes(path)) return null;
  return path + search + hash;
}

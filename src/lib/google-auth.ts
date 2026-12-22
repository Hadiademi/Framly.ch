/**
 * Whether Google sign-in is configured. NEXT_PUBLIC_, so server pages and
 * client forms can both gate on it (inlined at build time). Until the OAuth
 * client exists in Google Cloud AND the Supabase provider is enabled, the
 * button must not render at all: a visible button whose click dies silently
 * (provider returns 400, `busy` just resets) reads as "the site is broken".
 *
 * Kept out of the "use client" button module on purpose: a server component
 * importing a value from there gets a client reference, which is always
 * truthy, so the check would never hide anything.
 */
export const GOOGLE_AUTH_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

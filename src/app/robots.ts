import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/**
 * Pages that must stay out of search (sign-in, account, admin, shoots) carry
 * `noindex` themselves and are deliberately NOT disallowed here: a crawler that
 * may not fetch a page never sees its noindex and can still list the bare URL.
 * Access is protected by middleware and RLS, not by this file. Only the OAuth
 * callback, which is not a page, is blocked.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/auth/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

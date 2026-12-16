import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { createPublicClient } from "@/lib/supabase/public";
import { captureError } from "@/lib/observability";
import { getActiveCantonTypeCombos } from "@/lib/photographer-landing-combos";
import { hasPublicOpenShoots } from "@/lib/open-shoots";
import { isLandingIndexable, isProfileIndexable } from "@/lib/seo-indexing";
import { isListedPhotographer } from "@/lib/unlisted-photographers";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// Regenerate hourly, so new photographers appear (and suspended ones disappear)
// without waiting for the next deploy.
//
// Individual shoots are deliberately NOT listed: they are client orders, with
// the client's own title and brief, and only live for a few weeks.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = [
    "",
    "/impressum",
    "/datenschutz",
    "/agb",
    "/pricing",
    "/contact",
  ];
  const entries: MetadataRoute.Sitemap = [];
  for (const locale of routing.locales) {
    for (const p of staticPaths) {
      entries.push({
        url: `${SITE_URL}/${locale}${p}`,
        changeFrequency: "weekly",
        priority: p === "" ? 1 : 0.5,
      });
    }
  }
  // Directory pages (photographers + shoots browse) — high-value discovery
  // entry points, refreshed often as listings change. The shoots browse is left
  // out while it has nothing to show (the page is noindex then too).
  const directoryPaths = (await hasPublicOpenShoots())
    ? ["/photographers", "/shoots"]
    : ["/photographers"];
  for (const locale of routing.locales) {
    for (const p of directoryPaths) {
      entries.push({
        url: `${SITE_URL}/${locale}${p}`,
        changeFrequency: "daily",
        priority: 0.7,
      });
    }
  }
  // Public photographer profiles. Uses the anon public client (no cookies) —
  // the sitemap is anonymous public data, and reading cookies would force the
  // route to render dynamically on every crawl and log a spurious
  // dynamic-server-usage error through captureError. Only onboarded
  // (photographer_details exists), non-suspended photographers whose profile
  // has text or photos. One query (inner join; one photo id is enough to know),
  // paged so it neither builds a huge URL nor hits max_rows.
  try {
    const supabase = createPublicClient();
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, bio, photographer_details!inner(profile_id), portfolio_images(id)")
        .eq("role", "photographer")
        .eq("is_suspended", false)
        .order("id")
        .limit(1, { referencedTable: "portfolio_images" })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      for (const row of data ?? []) {
        if (!isListedPhotographer(row.id)) continue;
        if (!isProfileIndexable({ bio: row.bio, portfolioCount: row.portfolio_images.length }))
          continue;
        for (const locale of routing.locales) {
          entries.push({
            url: `${SITE_URL}/${locale}/photographers/${row.id}`,
            changeFrequency: "weekly",
            priority: 0.6,
          });
        }
      }
      if (!data || data.length < PAGE) break;
    }
  } catch (err) {
    // DB unreachable at build time — static entries still emitted, but record it.
    captureError(err, { scope: "sitemap.photographers" });
  }
  // Programmatic canton x shoot-type landing pages — only combos with enough
  // matching, non-suspended photographers to compare (isLandingIndexable) are
  // worth an index entry; emitting every possible combo regardless of listings
  // would be exactly the low-value sitemap bloat we want to avoid. Shared with
  // the directory page's "popular searches" block so both derive the same set
  // of "real" combos from one query.
  try {
    const combos = await getActiveCantonTypeCombos();
    for (const { canton, type, count } of combos) {
      if (!isLandingIndexable(count)) continue;
      for (const locale of routing.locales) {
        entries.push({
          url: `${SITE_URL}/${locale}/photographers/${canton}/${type}`,
          changeFrequency: "weekly",
          priority: 0.6,
        });
      }
    }
  } catch (err) {
    // DB unreachable at build time — static entries still emitted, but record it.
    captureError(err, { scope: "sitemap.landingPages" });
  }
  return entries;
}

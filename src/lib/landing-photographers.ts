import { unstable_cache } from "next/cache";
import { zurichDateString } from "@/lib/billing/zurich";
import { createPublicClient } from "@/lib/supabase/public";
import {
  compareByDefaultRank,
  getDirectoryBaseList,
  type DirectoryEntry,
} from "@/lib/photographer-directory";

/** How many of them the landing page lists as cards. */
export const LANDING_CARDS = 6;

/**
 * Pure selection for the landing page: directory default ranking, only
 * photographers with at least one portfolio photo, shown with their first one
 * (the same photo their profile opens with; they choose it by reordering).
 * The cover is ignored on purpose: covers are often wide banners or logos
 * that crop badly in the landing frames. Does not mutate `entries`.
 */
export function selectLandingPhotographers(
  entries: readonly DirectoryEntry[],
  firstPortfolioBy: ReadonlyMap<string, string>
): { entry: DirectoryEntry; photoPath: string }[] {
  const out: { entry: DirectoryEntry; photoPath: string }[] = [];
  for (const entry of [...entries].sort(compareByDefaultRank)) {
    const photoPath = firstPortfolioBy.get(entry.profile_id);
    if (!photoPath) continue;
    out.push({ entry, photoPath });
  }
  return out;
}

/**
 * Today's entry for the big landing picture. Everyone gets one day before
 * anyone gets a second, whatever their plan; the day changes at midnight in
 * Zurich. Ordered by id, so a change in the ranking does not reshuffle it.
 * Call it per request, outside the data cache.
 */
export function pickOfTheDay<T extends { id: string }>(
  list: readonly T[],
  now: Date
): T | null {
  if (list.length === 0) return null;
  const day = Date.parse(`${zurichDateString(now)}T00:00:00Z`) / 86_400_000;
  const byId = [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
  return byId[day % byId.length];
}

/**
 * The listed photographers with a portfolio photo, best ranked first, for the landing
 * page when no shoot is open. Cached at the data layer under the directory tag, so the
 * existing directory invalidation reaches it too.
 */
export const getLandingPhotographers = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    // Already excludes suspended and unlisted accounts.
    const list = await getDirectoryBaseList({});

    const ids = list.map((x) => x.profile_id);
    const { data: rows } = ids.length
      ? await supabase
          .from("portfolio_images")
          .select("photographer_id, storage_path")
          .in("photographer_id", ids)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true })
      : { data: [] as { photographer_id: string; storage_path: string }[] };
    const firstPortfolioBy = new Map<string, string>();
    for (const r of rows ?? []) {
      if (!firstPortfolioBy.has(r.photographer_id))
        firstPortfolioBy.set(r.photographer_id, r.storage_path);
    }

    function publicUrl(bucket: "avatars" | "portfolio", path: string | null) {
      if (!path) return null;
      if (path.startsWith("http://") || path.startsWith("https://")) return path;
      return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    }

    return selectLandingPhotographers(list, firstPortfolioBy).map(({ entry: x, photoPath }) => ({
      id: x.profile_id,
      name: x.profile.display_name,
      city: x.profile.city as string | null,
      canton: x.profile.canton as string | null,
      avatarUrl: publicUrl("avatars", x.profile.avatar_url),
      coverUrl: publicUrl("portfolio", photoPath),
      verified: x.verification_status === "verified",
      isTopPartner: x.effective_tier === "premium",
      disciplines: x.disciplines ?? [],
      specialties: x.specialties ?? [],
      rating: x.rating,
      hourlyRate: x.hourly_rate_chf as number | null,
      memberSinceYear: new Date(x.profile.created_at).getFullYear(),
    }));
  },
  ["landing-photographers"],
  { revalidate: 120, tags: ["photographers-directory"] }
);

export type LandingPhotographer = Awaited<
  ReturnType<typeof getLandingPhotographers>
>[number];

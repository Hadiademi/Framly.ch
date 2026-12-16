import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import {
  compareByDefaultRank,
  getDirectoryBaseList,
  type DirectoryEntry,
} from "@/lib/photographer-directory";

const LANDING_LIMIT = 6;

/**
 * Pure selection for the landing page: directory default ranking, only
 * photographers with a real picture (cover_path, else their first portfolio
 * image), at most `limit`. Does not mutate `entries`.
 */
export function selectLandingPhotographers(
  entries: readonly DirectoryEntry[],
  firstPortfolioBy: ReadonlyMap<string, string>,
  limit: number
): { entry: DirectoryEntry; coverPath: string }[] {
  const out: { entry: DirectoryEntry; coverPath: string }[] = [];
  for (const entry of [...entries].sort(compareByDefaultRank)) {
    const coverPath =
      entry.cover_path ?? firstPortfolioBy.get(entry.profile_id) ?? null;
    if (!coverPath) continue;
    out.push({ entry, coverPath });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Up to six listed photographers with a picture, for the landing page when no
 * shoot is open. Cached at the data layer under the directory tag, so the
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

    return selectLandingPhotographers(
      list,
      firstPortfolioBy,
      LANDING_LIMIT
    ).map(({ entry: x, coverPath }) => ({
      id: x.profile_id,
      name: x.profile.display_name,
      city: x.profile.city as string | null,
      canton: x.profile.canton as string | null,
      avatarUrl: publicUrl("avatars", x.profile.avatar_url),
      coverUrl: publicUrl("portfolio", coverPath),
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

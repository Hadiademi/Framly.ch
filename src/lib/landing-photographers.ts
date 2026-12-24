import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import {
  compareByDefaultRank,
  getDirectoryBaseList,
  type DirectoryEntry,
} from "@/lib/photographer-directory";
import { getStoredPhoto, type StoredPhoto } from "@/lib/portfolio-photo";
import {
  LANDING_TYPES,
  PHOTOGRAPHER_PICKS,
  TYPE_PICKS,
  type LandingType,
} from "@/lib/landing/picks";
import { locate } from "@/lib/locate";

/** The whole list goes to the browser (it re-sorts by distance), so it is capped. */
const MAX_PHOTOGRAPHERS = 120;

/** Each photographer's portfolio paths, in the order they chose. */
type Portfolios = ReadonlyMap<string, readonly string[]>;

/**
 * Pure selection for the landing page: directory default ranking, only
 * photographers with at least one portfolio photo. The cover is ignored on
 * purpose: covers are often wide banners or logos. Does not mutate `entries`.
 */
export function selectLandingPhotographers(
  entries: readonly DirectoryEntry[],
  portfolios: Portfolios
): { entry: DirectoryEntry; print: string; focus: string | null; wall: string }[] {
  return [...entries]
    .sort(compareByDefaultRank)
    .flatMap((entry) => {
      const paths = portfolios.get(entry.profile_id) ?? [];
      if (paths.length === 0) return [];
      const pick = PHOTOGRAPHER_PICKS[entry.profile_id];
      const printPicked = pick !== undefined && paths.includes(pick.print);
      return [
        {
          entry,
          print: printPicked ? pick.print : paths[0],
          focus: printPicked ? (pick.focus ?? null) : null,
          wall: pick !== undefined && paths.includes(pick.wall) ? pick.wall : paths[0],
        },
      ];
    })
    .slice(0, MAX_PHOTOGRAPHERS);
}

/**
 * One photographer and their photo(s) per word of the type list: Framly's pick
 * while it is still online, else the first photo of whoever offers this type
 * and the fewest others. A type nobody offers is left out.
 */
export function selectTypePhotos(
  entries: readonly DirectoryEntry[],
  portfolios: Portfolios
): { type: LandingType; entry: DirectoryEntry; paths: string[] }[] {
  const byId = new Map(entries.map((e) => [e.profile_id, e]));
  return LANDING_TYPES.flatMap((type) => {
    const pick = TYPE_PICKS[type];
    const picked = byId.get(pick.photographerId);
    const online = (portfolios.get(pick.photographerId) ?? []).filter((p) =>
      pick.paths.includes(p)
    );
    if (picked && online.length > 0) return [{ type, entry: picked, paths: online }];

    const specialist = [...entries]
      .filter((e) => e.specialties?.includes(type) && portfolios.get(e.profile_id)?.length)
      .sort(
        (a, b) =>
          (a.specialties?.length ?? 0) - (b.specialties?.length ?? 0) ||
          compareByDefaultRank(a, b)
      )[0];
    if (!specialist) return [];
    return [{ type, entry: specialist, paths: [portfolios.get(specialist.profile_id)![0]] }];
  });
}

export type LandingPhoto = StoredPhoto;

/**
 * What the landing page shows of the photographers: the people, best ranked
 * first, with their place on the map, and the photos for the list of shoot
 * types. Cached under the directory tag, so the existing directory
 * invalidation reaches it too.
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
    const portfolios = new Map<string, string[]>();
    for (const r of rows ?? []) {
      const paths = portfolios.get(r.photographer_id);
      if (paths) paths.push(r.storage_path);
      else portfolios.set(r.photographer_id, [r.storage_path]);
    }

    const [people, types] = await Promise.all([
      Promise.all(
        selectLandingPhotographers(list, portfolios).map(async ({ entry, print, focus, wall }) => ({
          id: entry.profile_id,
          name: entry.profile.display_name,
          city: entry.profile.city,
          ...locate(entry.profile.city, entry.profile.canton),
          verified: entry.verification_status === "verified",
          hourlyRate: entry.hourly_rate_chf,
          print: { ...(await getStoredPhoto(print)), focus },
          wall: await getStoredPhoto(wall),
        }))
      ),
      Promise.all(
        selectTypePhotos(list, portfolios).map(async ({ type, entry, paths }) => ({
          type,
          photographerId: entry.profile_id,
          name: entry.profile.display_name,
          city: entry.profile.city,
          photos: await Promise.all(paths.map(getStoredPhoto)),
        }))
      ),
    ]);
    return { people, types };
  },
  ["landing-people"],
  { revalidate: 120, tags: ["photographers-directory"] }
);

type LandingPeople = Awaited<ReturnType<typeof getLandingPhotographers>>;
export type LandingPhotographer = LandingPeople["people"][number];
export type LandingTypePhotos = LandingPeople["types"][number];

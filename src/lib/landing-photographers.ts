import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import {
  compareByDefaultRank,
  getDirectoryBaseList,
  type DirectoryEntry,
} from "@/lib/photographer-directory";
import { readImageSize, type ImageSize } from "@/lib/image-size";
import {
  LANDING_TYPES,
  PHOTOGRAPHER_PICKS,
  TYPE_PICKS,
  type LandingType,
} from "@/lib/landing/picks";
import { resolvePlace, type Place, type PlacesFile } from "@/lib/swiss-places";
import placesJson from "@/lib/swiss-places/places.json";

/** The whole list goes to the browser (it re-sorts by distance), so it is capped. */
const MAX_PHOTOGRAPHERS = 120;
/** Shape used when a photo's size cannot be read; the photo is then cropped to it. */
const FALLBACK_SIZE: ImageSize = { width: 3, height: 2 };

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

/**
 * Size of a stored photo. A photo's URL never gets another content (every
 * upload has a new name), so an answer is kept for good; a failure is not.
 */
const readStoredSize = unstable_cache(
  async (url: string): Promise<ImageSize> => {
    // The header nearly always fits in 64 KB; some cameras put more before it.
    for (const last of [65_535, 1_048_575]) {
      const res = await fetch(url, {
        headers: { Range: `bytes=0-${last}` },
        signal: AbortSignal.timeout(4_000),
        cache: "no-store",
      });
      if (!res.ok) break;
      const size = readImageSize(new Uint8Array(await res.arrayBuffer()));
      if (size) return size;
    }
    throw new Error("image size unreadable");
  },
  ["portfolio-photo-size"],
  { revalidate: false }
);

export type LandingPhoto = ImageSize & { src: string };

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

    async function photo(path: string): Promise<LandingPhoto> {
      // A path is what its photographer wrote into the row. Only files in our
      // own storage are read here, never an address someone else chose.
      if (/^https?:\/\//.test(path)) return { src: path, ...FALLBACK_SIZE };
      const src = supabase.storage.from("portfolio").getPublicUrl(path).data.publicUrl;
      return { src, ...(await readStoredSize(src).catch(() => FALLBACK_SIZE)) };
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
          print: { ...(await photo(print)), focus },
          wall: await photo(wall),
        }))
      ),
      Promise.all(
        selectTypePhotos(list, portfolios).map(async ({ type, entry, paths }) => ({
          type,
          photographerId: entry.profile_id,
          name: entry.profile.display_name,
          city: entry.profile.city,
          photos: await Promise.all(paths.map(photo)),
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

const places = placesJson as unknown as PlacesFile;

/** Where a profile or a shoot sits on the map; `exact` unless only the canton is known. */
export function locate(
  city: string | null,
  canton: string | null
): { place: Place | null; exact: boolean } {
  return resolvePlace(places, city, canton) ?? { place: null, exact: false };
}

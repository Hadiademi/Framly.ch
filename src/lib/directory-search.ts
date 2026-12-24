import "server-only";
import { nearestFirst } from "@/components/landing/near";
import { getSessionUser } from "@/lib/auth";
import { readDirectoryParams, type DirectoryParams, type RawParams } from "@/lib/directory-params";
import { findPlace, locate, type Location } from "@/lib/locate";
import {
  applyDirectoryOverlay,
  compareByDefaultRank,
  getDirectoryBaseList,
  type DirectoryEntry,
} from "@/lib/photographer-directory";
import { getLeadPhotos } from "@/lib/photographer-photos";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import { createClient } from "@/lib/supabase/server";
import type { Place } from "@/lib/swiss-places";

/** A directory entry with its place, and the way there when one was asked for. */
type Found = DirectoryEntry & Location & { km: number | null };

const SORT: Record<
  NonNullable<DirectoryParams["sort"]>,
  (a: DirectoryEntry, b: DirectoryEntry) => number
> = {
  rating: compareByDefaultRank,
  newest: (a, b) => b.profile.created_at.localeCompare(a.profile.created_at),
  price: (a, b) => (a.hourly_rate_chf ?? Infinity) - (b.hourly_rate_chf ?? Infinity),
};

async function getSavedIds(): Promise<Set<string>> {
  const viewer = await getSessionUser();
  if (!viewer) return new Set();
  const supabase = await createClient();
  const { data } = await supabase
    .from("favorites")
    .select("photographer_id")
    .eq("user_id", viewer.id);
  return new Set((data ?? []).map((f) => f.photographer_id));
}

/**
 * Everyone who matches a link to the directory, in order. The page and the
 * count on the filters' button (/api/directory/count) both ask here, so the
 * promised number is always the one that shows.
 */
export async function searchDirectory(raw: RawParams): Promise<{
  /** What was understood; `near` with the place's own name. */
  params: DirectoryParams;
  near: Place | null;
  found: Found[];
}> {
  const params = readDirectoryParams(raw);
  const near = findPlace(params.near);
  if (near) params.near = near.name;
  else delete params.near;
  // Without a place this is the order anyway.
  if (!near && params.sort === "rating") delete params.sort;

  const [base, savedIds] = await Promise.all([
    getDirectoryBaseList(params),
    params.saved ? getSavedIds() : null,
  ]);
  const ranked = applyDirectoryOverlay(base, {
    minRating: Number(params.minRating ?? 0),
    query: params.q?.toLowerCase() ?? "",
    savedIds,
  })
    .sort(compareByDefaultRank)
    .map((x) => ({ ...x, ...locate(x.profile.city, x.profile.canton) }));

  const found = near
    ? nearestFirst(ranked, near)
    : ranked.map((x) => ({ ...x, km: null }));
  // Without a wish of the visitor's: the nearest, or the default ranking.
  if (params.sort) found.sort(SORT[params.sort]);
  return { params, near, found };
}

/** One photographer as the directory shows them; goes to the browser. */
export type Person = {
  id: string;
  name: string;
  city: string | null;
  canton: DirectoryParams["canton"] | null;
  place: Pick<Place, "x" | "y"> | null;
  km: number | null;
  verified: boolean;
  /** Part of the Premium plan. */
  topPartner: boolean;
  types: string[];
  hourlyRate: number | null;
  rating: { avg: number; count: number };
  photo: StoredPhoto | null;
};

export async function toPeople(found: readonly Found[]): Promise<Person[]> {
  const photos = await getLeadPhotos(found.map((x) => x.profile_id));
  return found.map((x) => ({
    id: x.profile_id,
    name: x.profile.display_name,
    city: x.profile.city,
    canton: x.profile.canton as Person["canton"],
    place: x.place && { x: x.place.x, y: x.place.y },
    km: x.km,
    verified: x.verification_status === "verified",
    topPartner: x.effective_tier === "premium",
    types: x.specialties ?? [],
    hourlyRate: x.hourly_rate_chf,
    rating: x.rating,
    photo: photos.get(x.profile_id)?.[0] ?? null,
  }));
}

export type PersonDot = Pick<Person, "id" | "name" | "place">;

/** More dots than this only make the map heavier, not fuller. */
const MAX_DOTS = 120;

export function toDots(found: readonly Found[]): PersonDot[] {
  return found.slice(0, MAX_DOTS).map((x) => ({
    id: x.profile_id,
    name: x.profile.display_name,
    place: x.place && { x: x.place.x, y: x.place.y },
  }));
}

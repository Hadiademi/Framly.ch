import "server-only";
import { kmBetween, locate, type Location } from "@/lib/locate";
import { getDirectoryBaseList, type DirectoryEntry } from "@/lib/photographer-directory";
import { getLeadPhotos } from "@/lib/photographer-photos";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import { distanceKm } from "@/lib/swiss-places";

export type NearbyPhotographer = {
  id: string;
  name: string;
  city: string | null;
  /** Null when one of the two places is not on the map. */
  km: number | null;
  verified: boolean;
  hourlyRate: number | null;
  topPartner: boolean;
  /** Their town, for the relief that stands in for a missing photo. */
  place: { x: number; y: number } | null;
  photo: StoredPhoto | null;
};

type Located = DirectoryEntry & { location: Location };

const withLocation = (entry: DirectoryEntry): Located => ({
  ...entry,
  location: locate(entry.profile.city, entry.profile.canton),
});

/**
 * Everybody a shoot reaches: who covers its canton and offers photo or video,
 * whichever it is about. The same match notify_matching_photographers() makes
 * in the database, minus suspended and unlisted accounts.
 */
export async function reachedPhotographers(shoot: {
  canton: string;
  discipline: string;
}): Promise<Located[]> {
  const list = await getDirectoryBaseList({
    canton: shoot.canton,
    discipline: shoot.discipline,
  });
  return list.map(withLocation);
}

/** Every photographer's town, for the dots on a map about nobody in particular. */
export async function photographerPlaces() {
  const list = await getDirectoryBaseList({});
  return list.map(({ profile_id, profile }) => ({
    id: profile_id,
    place: locate(profile.city, profile.canton).place,
  }));
}

/**
 * The photographers to show a client for a place. Chosen are people who work
 * there, then who offers this kind of shoot, then the nearest; whoever has a
 * photo before whoever has none, since here the photos do the talking. They
 * come back nearest first. `partnersFirst` gives Premium its place at the
 * front of the start page.
 */
export async function nearbyPhotographers({
  from,
  canton,
  type,
  discipline,
  without = [],
  partnersFirst = false,
  limit,
}: {
  from: Location;
  canton: string | null;
  type?: string;
  discipline?: string;
  without?: readonly string[];
  partnersFirst?: boolean;
  limit: number;
}): Promise<NearbyPhotographer[]> {
  const left = new Set(without);
  const away = ({ place }: Location) =>
    place && from.place ? distanceKm(place, from.place) : Infinity;

  const ranked = (await getDirectoryBaseList({ discipline }))
    .filter((e) => !left.has(e.profile_id))
    .map((entry) => {
      const located = withLocation(entry);
      const covers = !!canton && !!entry.coverage_cantons?.includes(canton);
      return {
        ...located,
        away: away(located.location),
        rank: [
          // Without a canton nobody can be said to work elsewhere.
          partnersFirst && (covers || !canton) && entry.effective_tier === "premium",
          covers,
          !!type && !!entry.specialties?.includes(type),
        ],
      };
    })
    .sort((a, b) => {
      for (let i = 0; i < a.rank.length; i++) {
        if (a.rank[i] !== b.rank[i]) return a.rank[i] ? -1 : 1;
      }
      return a.away === b.away ? 0 : a.away - b.away;
    })
    // More than needed, so that people without a photo can be passed over.
    .slice(0, limit * 4);

  const photos = await getLeadPhotos(ranked.map((e) => e.profile_id));
  const people = ranked.map((e): NearbyPhotographer => ({
    id: e.profile_id,
    name: e.profile.display_name,
    city: e.profile.city,
    km: kmBetween(e.location, from),
    verified: e.verification_status === "verified",
    hourlyRate: e.hourly_rate_chf,
    topPartner: e.effective_tier === "premium",
    place: e.location.place ? { x: e.location.place.x, y: e.location.place.y } : null,
    photo: photos.get(e.profile_id)?.[0] ?? null,
  }));
  const chosen = [...people.filter((p) => p.photo), ...people.filter((p) => !p.photo)].slice(0, limit);
  const leads = (p: NearbyPhotographer) => partnersFirst && p.topPartner;
  return chosen.sort(
    (a, b) =>
      Number(leads(b)) - Number(leads(a)) || (a.km ?? Infinity) - (b.km ?? Infinity) || 0
  );
}

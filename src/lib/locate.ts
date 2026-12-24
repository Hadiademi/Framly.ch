import "server-only";
import {
  distanceKm,
  resolvePlace,
  searchPlaces,
  type Place,
  type PlacesFile,
} from "@/lib/swiss-places";
import placesJson from "@/lib/swiss-places/places.json";

const places = placesJson as unknown as PlacesFile;

export type Location = {
  place: Place | null;
  /** False when only the canton is known and its main place stands in. */
  exact: boolean;
};

// A lookup walks all 4000 localities and a list asks for the same few towns
// again and again. City names are typed by people, so the memory is capped.
const known = new Map<string, Location>();
const MAX_KNOWN = 2_000;

/** Where a profile or a shoot sits on the map. */
export function locate(city: string | null, canton: string | null): Location {
  const key = `${canton ?? ""}/${city ?? ""}`;
  const before = known.get(key);
  if (before) return before;
  const found = resolvePlace(places, city, canton) ?? { place: null, exact: false };
  if (known.size >= MAX_KNOWN) known.clear();
  known.set(key, found);
  return found;
}

/** The place in a `near=` parameter: a postcode or a name ("7000", "Chur"). */
export function findPlace(query: string | undefined): Place | null {
  return query ? (searchPlaces(places, query.slice(0, 60), 1)[0] ?? null) : null;
}

/**
 * Kilometres between two located things, or null when one of them is only
 * known by its canton: a made-up distance is worse than none.
 */
export function kmBetween(a: Location, b: Location): number | null {
  if (!a.place || !b.place || !a.exact || !b.exact) return null;
  return Math.round(distanceKm(a.place, b.place));
}

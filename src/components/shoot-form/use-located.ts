"use client";

import { useEffect, useMemo, useState } from "react";
import { resolvePlace, type Place, type PlacesFile } from "@/lib/swiss-places";
import { loadPlaces } from "@/lib/use-place-search";

export type Located = { place: Place; exact: boolean } | null;

/**
 * Where the shoot's place sits on the map. Loads the list of places when
 * there is one to look up; null until then, and for a place nobody knows.
 */
export function useLocated(city: string | undefined, canton: string | undefined): Located {
  const [places, setPlaces] = useState<PlacesFile | null>(null);
  const wanted = Boolean(city) && places === null;

  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    loadPlaces().then(
      (file) => {
        if (!gone) setPlaces(file);
      },
      () => {} // Offline: the map stays without its dot.
    );
    return () => {
      gone = true;
    };
  }, [wanted]);

  return useMemo(
    () => (places && city ? resolvePlace(places, city, canton ?? null) : null),
    [places, city, canton]
  );
}

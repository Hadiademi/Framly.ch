import { useTranslations } from "next-intl";
import { distanceKm, type Place } from "@/lib/swiss-places";

type Located = { place: Place | null; exact: boolean };

/** With the distance in km; null when the address names no known place. */
export type Near<T> = T & { km: number | null };

/**
 * Nearest first. Equal distances keep the order they came in (best ranked or
 * newest first), and whoever has no place at all comes last.
 */
export function nearestFirst<T extends Located>(items: readonly T[], from: Place): Near<T>[] {
  return items
    .map((item) => {
      const away = item.place ? distanceKm(item.place, from) : Infinity;
      return { item: { ...item, km: item.exact ? Math.round(away) : null }, away };
    })
    .sort((a, b) => (a.away === b.away ? 0 : a.away - b.away))
    .map(({ item }) => item);
}

/** "Zizers, 9 km", "Chur, vor Ort", or just the place when it is not on the map. */
export function useWhere() {
  const t = useTranslations("landing");
  return (city: string | null, km: number | null): string | null => {
    if (!city || km === null) return city;
    return km < 2 ? t("onSite", { place: city }) : t("kmAway", { place: city, km });
  };
}

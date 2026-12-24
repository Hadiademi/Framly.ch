import { formatChfAmount, formatLongDate } from "@/lib/format";

/**
 * Short phrases every page needs, worded once. `t` is the translator of the
 * "kit" messages, from getTranslations("kit") or useTranslations("kit").
 */
type Phrase =
  | "kmAway"
  | "onSite"
  | "budgetRange"
  | "budgetOpen"
  | "reliefOf"
  | "ratePerHour"
  | "ratingOf"
  | "fromTime";
type Translate = (key: Phrase, values?: Record<string, string | number>) => string;

/** "Zizers, 9 km", "Chur, vor Ort", or just the place when it is not on the map. */
export function whereText(t: Translate, city: string | null, km: number | null): string | null {
  if (!city || km === null) return city;
  return km < 2 ? t("onSite", { place: city }) : t("kmAway", { place: city, km });
}

/** "19. Juni 2027, ab 17:30 Uhr", or only the date while the hour is open. */
export function whenText(
  t: Translate,
  locale: string,
  shoot: { shoot_date: string; start_time?: string | null }
): string {
  const date = formatLongDate(shoot.shoot_date, locale);
  return shoot.start_time ? t("fromTime", { date, time: shoot.start_time.slice(0, 5) }) : date;
}

/** "CHF 800 bis 1’200", or "Budget offen". */
export function budgetText(t: Translate, min: number | null, max: number | null): string {
  if (min === null || max === null) return t("budgetOpen");
  return t("budgetRange", { min: formatChfAmount(min), max: formatChfAmount(max) });
}

/** "ab CHF 90 pro Stunde" */
export function rateText(t: Translate, rate: number | null): string | null {
  return rate ? t("ratePerHour", { amount: formatChfAmount(rate) }) : null;
}

/** What a map close-up shows: "Relief rund um Thun". */
export function reliefText(t: Translate, city: string): string {
  return t("reliefOf", { place: city });
}

/** "4.5 von 5" */
export function ratingText(t: Translate, value: number): string {
  return t("ratingOf", { value: Math.round(value * 10) / 10 });
}

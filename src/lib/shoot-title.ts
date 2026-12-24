import { atPlace } from "@/lib/swiss-places";

const MAX_TITLE = 120;

/** The typed title, or the generated one when the poster left it empty. */
export function resolveShootTitle(title: string | undefined, auto: string): string {
  const typed = title?.trim();
  if (typed) return typed;
  return auto.trim().slice(0, MAX_TITLE).trim();
}

type Translate = (key: string, values?: Record<string, string>) => string;

/**
 * "Hochzeit in Chur", "Mariage au Locle": what a shoot is called when its
 * client leaves the title empty. `t` reads all messages, not one namespace.
 */
export function autoShootTitle(t: Translate, locale: string, type: string, city: string): string {
  const at = atPlace(city.trim(), locale);
  // "Andere in Chur" would say nothing.
  return type === "other"
    ? t("createShoot.autoTitleOther", { at })
    : t("createShoot.autoTitle", { type: t(`shoot.types.${type}`), at });
}

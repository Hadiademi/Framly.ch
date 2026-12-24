import { CANTONS, DISCIPLINES, SHOOT_TYPES } from "@/lib/validation/photographer";

const SORTS = ["rating", "newest", "price"] as const;

/** What a link to the directory can ask for (the page number aside). */
export type DirectoryParams = {
  type?: (typeof SHOOT_TYPES)[number];
  /** Works in this canton (coverage), wherever the person lives. */
  canton?: (typeof CANTONS)[number];
  /** Name or postcode of a place: the nearest come first. */
  near?: string;
  discipline?: (typeof DISCIPLINES)[number];
  minRating?: string;
  verified?: "1";
  saved?: "1";
  q?: string;
  sort?: (typeof SORTS)[number];
};

export type RawParams = Record<string, string | string[] | undefined>;

function oneOf<T extends string>(all: readonly T[], value: string): T | undefined {
  return all.find((x) => x === value);
}

/**
 * The address bar, cleaned: a value nobody offers (an old link, a typo) is
 * left out instead of leading to an empty page.
 */
export function readDirectoryParams(raw: RawParams): DirectoryParams {
  const get = (key: string) => {
    const value = raw[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const minRating = Number(get("minRating"));
  const all: DirectoryParams = {
    type: oneOf(SHOOT_TYPES, get("type")),
    canton: oneOf(CANTONS, get("canton")),
    near: get("near") || undefined,
    discipline: oneOf(DISCIPLINES, get("discipline")),
    minRating: minRating > 0 && minRating <= 5 ? String(minRating) : undefined,
    verified: get("verified") ? "1" : undefined,
    saved: get("saved") ? "1" : undefined,
    q: get("q") || undefined,
    sort: oneOf(SORTS, get("sort")),
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as DirectoryParams;
}

export function directoryHref(params: DirectoryParams): string {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => !!entry[1])
  ).toString();
  return query ? `/photographers?${query}` : "/photographers";
}

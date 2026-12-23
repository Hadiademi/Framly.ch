import type { Place } from "@/lib/swiss-places";
import s from "./landing.module.css";

const percent = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

/** A point on the map; the relief pictures share one projection. */
export function at(place: Pick<Place, "x" | "y">): React.CSSProperties {
  return { left: percent(place.x), top: percent(place.y) };
}

/**
 * Where a phone's narrow window holds the place (see .map in the CSS): in the
 * middle, except where the photo print in the top right corner would cover it.
 */
export function mapFocus(place: Pick<Place, "x" | "y">): React.CSSProperties {
  const north = place.y < 0.44;
  const east = place.x > 0.8;
  return {
    "--px": place.x,
    "--py": place.y,
    "--hold-x": north ? "36vw" : "50vw",
    "--hold-y": east ? "205px" : "178px",
    "--slack": east ? "60px" : "0px",
  } as React.CSSProperties;
}

/** Near the right edge the name goes to the left of the dot. */
export function tagSide(place: Pick<Place, "x">): "left" | "right" {
  return place.x > 0.72 ? "left" : "right";
}

/** Dots closer together than this read as one smudge; the first one stays. */
const MIN_GAP = 0.008;

export function spreadDots<T extends { place: Place | null }>(
  items: readonly T[]
): (T & { place: Place })[] {
  const out: (T & { place: Place })[] = [];
  for (const item of items) {
    const { place } = item;
    if (!place) continue;
    if (out.some((o) => Math.hypot(o.place.x - place.x, (o.place.y - place.y) / 1.8) < MIN_GAP)) {
      continue;
    }
    out.push({ ...item, place });
  }
  return out;
}

/** Name tag beside a dot on the map. */
export function Tag({
  side,
  children,
}: {
  side: "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <span className={s.tag} data-side={side}>
      {children}
    </span>
  );
}

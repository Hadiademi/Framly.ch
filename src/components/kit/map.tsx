import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { Place } from "@/lib/swiss-places";
import s from "./kit.module.css";

type Point = Pick<Place, "x" | "y">;

const percent = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;
const at = (place: Point): React.CSSProperties => ({
  left: percent(place.x),
  top: percent(place.y),
});

/**
 * Switzerland as a relief, with dots on it. Day or night comes from the
 * surroundings (theme, data-night). On phones the window is `height` px high
 * and shows the part around `focus`.
 */
export function SwissMap({
  focus,
  label,
  height = 300,
  picture,
  children,
  className = "",
}: {
  focus: Point;
  /** What the map shows, for people who cannot see it. */
  label: string;
  height?: number;
  /** Another picture than the resting one (the light of an hour). */
  picture?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`${s.window} ${className}`}
      style={
        {
          "--px": focus.x,
          "--py": focus.y,
          "--window": `${height}px`,
        } as React.CSSProperties
      }
    >
      <div className={s.map}>
        {picture ?? <div className={s.relief} />}
        {children}
      </div>
    </div>
  );
}

type DotProps = {
  place: Point;
  /** `here` is the one place the page is about. */
  kind?: "here" | "other";
  /** Bigger: the one that is pointed at. */
  on?: boolean;
  /** Goes on with a flash, after `delay` seconds. */
  lit?: boolean;
  delay?: number;
  /** Needed with `href`/`onClick`; without them the dot is only decoration. */
  label?: string;
  href?: string;
  onClick?: () => void;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
};

/**
 * A dot. The same thing is always in a list next to the map, so dots stay out
 * of the tab order: nobody should tab through forty of them.
 */
export function MapDot({
  place,
  kind = "other",
  on = false,
  lit = false,
  delay = 0,
  label,
  href,
  onClick,
  ...pointer
}: DotProps) {
  const props = {
    className: s.dot,
    "data-kind": kind,
    "data-on": on || undefined,
    "data-lit": lit || undefined,
    style: { ...at(place), ...(lit ? { animationDelay: `${delay}s` } : null) },
    ...pointer,
  };
  if (href) {
    // Not fetched ahead: there may be hundreds, and the list beside does it.
    return <Link href={href} prefetch={false} aria-label={label} tabIndex={-1} {...props} />;
  }
  if (onClick) {
    return (
      <button type="button" aria-label={label} tabIndex={-1} onClick={onClick} {...props} />
    );
  }
  return <i aria-hidden="true" {...props} />;
}

/** Name beside a dot; on the left of it near the right edge. */
export function MapTag({ place, children }: { place: Point; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={s.tag}
      data-side={place.x > 0.66 ? "left" : "right"}
      style={at(place)}
    >
      <span>{children}</span>
    </span>
  );
}

/** Dots closer together than this read as one smudge; the first one stays. */
const MIN_GAP = 0.008;

export function spreadDots<T extends { place: Point | null }>(
  items: readonly T[]
): (T & { place: Point })[] {
  const out: (T & { place: Point })[] = [];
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

/** The middle of the country, for a map that is about no place in particular. */
export const MIDDLE: Point = { x: 0.5, y: 0.45 };

/**
 * The relief close up around one place, in the middle of the frame: what a
 * shoot without a photo shows. Fills its parent; `zoom` is how wide the whole
 * country would be, in px.
 */
export function ReliefCrop({
  place,
  label,
  zoom = 1500,
  large = false,
  className = "",
}: {
  place: Point | null;
  label?: string;
  zoom?: number;
  /** Shown big: loads the large picture on phones too. */
  large?: boolean;
  className?: string;
}) {
  const point = place ?? MIDDLE;
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`${s.crop} h-full w-full ${className}`}
      data-large={large || undefined}
      style={
        { "--px": point.x, "--py": point.y, "--zoom": `${zoom}px` } as React.CSSProperties
      }
    >
      <i />
      {place ? <b /> : null}
    </span>
  );
}

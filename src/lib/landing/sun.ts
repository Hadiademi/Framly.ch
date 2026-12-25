/**
 * The light on the landing page's relief: real sun positions over Switzerland
 * (46.8° N, 8.2° E) on 21 June in Swiss summer time, the day the pictures in
 * `public/relief/v1` were rendered for.
 */

/** One picture every half hour, from 06:00 to 21:00. */
export const FIRST_HOUR = 6;
export const LAST_HOUR = 21;
export const FRAMES_PER_HOUR = 2;
export const FRAME_COUNT = (LAST_HOUR - FIRST_HOUR) * FRAMES_PER_HOUR + 1;
/** The light the page rests in, and the only picture it needs at first. */
export const RESTING_HOUR = 19.5;

const RAD = Math.PI / 180;
const DECLINATION = 23.44 * RAD;
const LATITUDE = 46.8 * RAD;

/** Unit vector to the sun: x east, y north, z up. */
export function sunVector(hour: number): { x: number; y: number; z: number } {
  const solarHour = hour - 2 + 8.2 / 15 - 0.03;
  const angle = (solarHour - 12) * 15 * RAD;
  return {
    x: -Math.cos(DECLINATION) * Math.sin(angle),
    y:
      Math.sin(DECLINATION) * Math.cos(LATITUDE) -
      Math.cos(DECLINATION) * Math.cos(angle) * Math.sin(LATITUDE),
    z:
      Math.sin(DECLINATION) * Math.sin(LATITUDE) +
      Math.cos(DECLINATION) * Math.cos(angle) * Math.cos(LATITUDE),
  };
}

export type Light =
  | "golden"
  | "morningLight"
  | "eveningLight"
  | "morning"
  | "afternoon"
  | "midday";

/** What a photographer would call the light at this hour. */
export function lightAt(hour: number): Light {
  const elevation = Math.asin(sunVector(hour).z) / RAD;
  const beforeNoon = hour < 13.5;
  if (elevation < 9) return "golden";
  if (elevation < 25) return beforeNoon ? "morningLight" : "eveningLight";
  if (elevation < 50) return beforeNoon ? "morning" : "afternoon";
  return "midday";
}

/** "19:30", in steps of a quarter of an hour. */
export function clockAt(hour: number): string {
  const whole = Math.floor(hour + 1e-6);
  const minutes = Math.floor((hour - whole) * 4 + 1e-6) * 15;
  return `${String(whole).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** The hour of a clock time: "17:30" -> 17.5. */
export function hourOf(clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours + minutes / 60;
}

/** The shadow the photo print casts in the same light as the relief. */
export function printShadow(hour: number): string {
  const sun = sunVector(hour);
  const length = Math.min(46, 9 / Math.tan(Math.asin(sun.z)));
  const flat = Math.hypot(sun.x, sun.y) || 1;
  const dx = ((-sun.x / flat) * length).toFixed(1);
  const dy = ((sun.y / flat) * length * 0.8).toFixed(1);
  const blur = (5 + length * 0.55).toFixed(1);
  return `0 0 2px rgb(10 10 10 / 0.22), ${dx}px ${dy}px ${blur}px rgb(10 10 10 / 0.3)`;
}

/** Pictures further apart than an hour do not blend: their shadows would show twice. */
const WIDEST_BLEND = 2;

/**
 * The two pictures around an hour, among those that are there, and how far it
 * is from the first to the second. Null while there is none.
 */
export function framesAt(
  hour: number,
  has: (frame: number) => boolean = () => true
): { from: number; to: number; blend: number } | null {
  const last = FRAME_COUNT - 1;
  const position = Math.max(0, Math.min(last, (hour - FIRST_HOUR) * FRAMES_PER_HOUR));
  let from = Math.floor(position);
  let to = Math.min(from + 1, last);
  while (from >= 0 && !has(from)) from--;
  while (to <= last && !has(to)) to++;
  if (from < 0 && to > last) return null;
  if (from < 0) return { from: to, to, blend: 0 };
  if (to > last || to === from) return { from, to: from, blend: 0 };
  if (to - from > WIDEST_BLEND) {
    const nearest = position - from <= to - position ? from : to;
    return { from: nearest, to: nearest, blend: 0 };
  }
  return { from, to, blend: (position - from) / (to - from) };
}

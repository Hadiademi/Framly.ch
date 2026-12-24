import { CANTONS, SHOOT_TYPES } from "@/lib/validation/photographer";
import type { CreateShootInput } from "@/lib/validation/shoot";

export type ShootFormStart = Partial<
  Pick<CreateShootInput, "type" | "locationCity" | "locationPostcode" | "canton" | "startTime">
>;

type Params = Record<string, string | string[] | undefined>;

/**
 * What a link to the order form already knows, e.g. from the landing page's
 * map: `ort` and `kanton` (only together) with `plz`, `zeit` ("17:30") and
 * `art`. Anything that does not fit is left out.
 */
export function shootFormStart({ ort, kanton, plz, zeit, art }: Params): ShootFormStart {
  const start: ShootFormStart = {};
  const canton = CANTONS.find((c) => c === kanton);
  if (typeof ort === "string" && ort.trim() && ort.length <= 120 && canton) {
    start.locationCity = ort.trim();
    start.canton = canton;
    if (typeof plz === "string" && /^\d{4}$/.test(plz)) start.locationPostcode = plz;
  }
  if (typeof zeit === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(zeit)) start.startTime = zeit;
  const type = SHOOT_TYPES.find((x) => x === art);
  if (type) start.type = type;
  return start;
}

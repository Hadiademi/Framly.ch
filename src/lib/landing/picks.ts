import type { SHOOT_TYPES } from "@/lib/validation/photographer";

/**
 * Framly's own choice of portfolio photos for the landing page.
 *
 * Portfolio photos carry no shoot type, so the "what gets photographed" list
 * needs someone to say which photo is a wedding; and the photo a profile opens
 * with is not always the one that works in a small print. A pick counts only
 * while the photo is still in the portfolio of a listed photographer
 * (landing-photographers.ts checks); otherwise the page falls back by itself,
 * so nothing here can break the page or show a deleted photo.
 */

type ShootType = (typeof SHOOT_TYPES)[number];

const LEU = "0ff3fd31-848b-4338-a9d1-ae67014c4203";
const SAAGER = "124b2ffa-bead-4c9b-a92d-a7caf9f12a3e";
const AMGWERD = "1f4820aa-dc73-436f-b602-a82e4f12d42e";
const MYREN = "41d4e412-7df0-492f-a81d-9724b2821aa6";
const SCHNEIDER = "95309c5b-29fc-4354-8e98-f616d3340530";
const DE_NIGRO = "f73a030f-0810-4b3d-b147-50aec377986f";

/** The words of the list, in order; the page opens with `OPENING_TYPE`. */
export const LANDING_TYPES = [
  "wedding", "portrait", "sport", "event", "commercial", "architecture",
] as const satisfies readonly ShootType[];
export type LandingType = (typeof LANDING_TYPES)[number];
export const OPENING_TYPE: LandingType = "event";

/** One photo per type, or two upright ones side by side. */
export const TYPE_PICKS: Record<LandingType, { photographerId: string; paths: string[] }> = {
  wedding: {
    photographerId: DE_NIGRO,
    paths: [
      `${DE_NIGRO}/0021beb6-8ea6-4b65-a149-76d3437a2898.jpg`,
      `${DE_NIGRO}/4f032812-cfe6-41f9-a607-97d856e15eb9.jpg`,
    ],
  },
  portrait: {
    photographerId: SAAGER,
    paths: [`${SAAGER}/3ac86140-7501-4643-8266-7e4bcbfd9e72.jpg`],
  },
  sport: {
    photographerId: AMGWERD,
    paths: [`${AMGWERD}/6b9cf641-5de0-41d8-94f8-b99763c8ebe7.jpg`],
  },
  event: {
    photographerId: SAAGER,
    paths: [`${SAAGER}/c341ce30-af7b-4d80-ac1b-75c2a41f9b7f.jpg`],
  },
  commercial: {
    photographerId: SCHNEIDER,
    paths: [`${SCHNEIDER}/5cb5ab4d-69af-4c8a-9f68-699fd51a7ff3.jpg`],
  },
  architecture: {
    photographerId: LEU,
    paths: [`${LEU}/0e25be65-5ed4-492b-b57e-d5f0f611c59f.jpg`],
  },
};

/**
 * `print`: the small print beside the map (cropped to 5:6 around `focus`, a
 * CSS object-position). `wall`: the uncropped photo in the list of people.
 */
export const PHOTOGRAPHER_PICKS: Record<
  string,
  { print: string; focus?: string; wall: string }
> = {
  [LEU]: {
    print: `${LEU}/57c153b9-e06f-47f7-ba42-ae1d49d8c81a.jpg`,
    wall: `${LEU}/57c153b9-e06f-47f7-ba42-ae1d49d8c81a.jpg`,
  },
  [SAAGER]: {
    print: `${SAAGER}/08521739-2434-48ae-96ee-bbd7f147ba34.jpg`,
    focus: "50% 60%",
    wall: `${SAAGER}/08521739-2434-48ae-96ee-bbd7f147ba34.jpg`,
  },
  [AMGWERD]: {
    print: `${AMGWERD}/6b9cf641-5de0-41d8-94f8-b99763c8ebe7.jpg`,
    focus: "42% 50%",
    wall: `${AMGWERD}/08bbd1a2-cd61-4731-9ed5-88d20471559b.jpg`,
  },
  [MYREN]: {
    print: `${MYREN}/d08f13d6-4e28-4161-b6e2-0ffff0914e76.jpg`,
    wall: `${MYREN}/d08f13d6-4e28-4161-b6e2-0ffff0914e76.jpg`,
  },
  [SCHNEIDER]: {
    print: `${SCHNEIDER}/5cb5ab4d-69af-4c8a-9f68-699fd51a7ff3.jpg`,
    focus: "56% 50%",
    wall: `${SCHNEIDER}/1ec81045-dd3b-4be5-85ef-80e2811257bd.jpg`,
  },
  [DE_NIGRO]: {
    print: `${DE_NIGRO}/0021beb6-8ea6-4b65-a149-76d3437a2898.jpg`,
    focus: "50% 78%",
    wall: `${DE_NIGRO}/1cc3b548-3ed7-428c-bfb6-beded8749528.jpg`,
  },
};

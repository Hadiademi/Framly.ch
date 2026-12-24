/**
 * Every Swiss locality with its place on the landing page's relief map.
 *
 * `places.json` is generated from the official directory of localities
 * (Ortschaftenverzeichnis, © swisstopo) and projected with the same camera the
 * relief pictures were rendered with: `x`/`y` are fractions of the picture, so
 * they stay valid for `public/relief/v1` only. This module holds the pure
 * rules; the data is passed in, because the browser loads it on demand.
 */

/** [postcode, name, canton, x * 1e4, y * 1e4, east, north] (LV95, 100 m units). */
type PlaceRow = [string, string, string, number, number, number, number];

/** `morePostcodes`: further postcodes of a place (8005 is Zürich, too). */
export type PlacesFile = { places: PlaceRow[]; morePostcodes: Record<string, number> };

export type Place = {
  postcode: string;
  name: string;
  canton: string;
  /** Position on the relief picture, 0 to 1. */
  x: number;
  y: number;
  /** LV95 kilometres, for distances. */
  east: number;
  north: number;
  /** Known by a name with several postcodes ("Zürich"): `postcode` is only one of them. */
  severalPostcodes?: true;
};

function toPlace(row: PlaceRow, postcode = row[0]): Place {
  return {
    postcode,
    name: row[1],
    canton: row[2],
    x: row[3] / 1e4,
    y: row[4] / 1e4,
    east: row[5] / 10,
    north: row[6] / 10,
  };
}

/** A place known by its name, not by a postcode. */
function namedPlace(file: PlacesFile, row: PlaceRow): Place {
  const several = Object.values(file.morePostcodes).includes(file.places.indexOf(row));
  return several ? { ...toPlace(row), severalPostcodes: true } : toPlace(row);
}

/** Lower case, no accents, single spaces: "St. Gallen" and "st gallen" meet. */
export function normalizePlaceName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// The directory knows each place by its local name only. These are the names
// people from the other language regions type, and short forms (normalized ->
// normalized).
const OTHER_NAMES: Record<string, string> = {
  altdorf: "altdorf ur",
  bale: "basel",
  bellinzone: "bellinzona",
  berne: "bern",
  biel: "biel bienne",
  bienne: "biel bienne",
  coire: "chur",
  davos: "davos platz",
  delsberg: "delemont",
  freiburg: "fribourg",
  geneva: "geneve",
  genf: "geneve",
  ginevra: "geneve",
  glaris: "glarus",
  losanna: "lausanne",
  lucerne: "luzern",
  lucerna: "luzern",
  martinach: "martigny",
  morat: "murten",
  neuenburg: "neuchatel",
  pruntrut: "porrentruy",
  "saint gall": "st gallen",
  "saint moritz": "st moritz",
  "sankt gallen": "st gallen",
  "sankt moritz": "st moritz",
  schaffhouse: "schaffhausen",
  schwytz: "schwyz",
  siders: "sierre",
  sitten: "sion",
  soleure: "solothurn",
  thoune: "thun",
  viege: "visp",
  winterthour: "winterthur",
  zoug: "zug",
  zurigo: "zurich",
};

// Merged municipalities and city districts, which the directory of localities
// does not know (normalized -> normalized). Only a whole name counts here: who
// types "altst" means Altstätten, not a part of Zürich.
const PARTS: Record<string, string> = {
  altstetten: "zurich",
  bumpliz: "bern",
  "glarus nord": "nafels",
  "glarus sud": "schwanden gl",
  hongg: "zurich",
  kleinbasel: "basel",
  oerlikon: "zurich",
  "rapperswil jona": "rapperswil sg",
  schwamendingen: "zurich",
  "val de ruz": "cernier",
  "val de travers": "couvet",
  wiedikon: "zurich",
  wollishofen: "zurich",
};

/** A name as the directory writes it, both normalized. */
const localName = (name: string) => OTHER_NAMES[name] ?? PARTS[name] ?? name;

/** "Wil" is "Wil SG" and "Wil AG" there: more than one place has the name. */
const isNamed = (row: PlaceRow, name: string, own = normalizePlaceName(row[1])) =>
  own === name || own === `${name} ${row[2].toLowerCase()}`;

/** "zurich oerlikon", then "zurich": what is left when words at the end go. */
function shorterNames(name: string): string[] {
  const words = name.split(" ");
  return words.slice(1).map((_, i) => words.slice(0, words.length - 1 - i).join(" "));
}

function placesAtPostcode(file: PlacesFile, start: string): Place[] {
  const main = file.places.filter((r) => r[0].startsWith(start)).map((r) => toPlace(r));
  const more = Object.entries(file.morePostcodes)
    .filter(([postcode]) => postcode.startsWith(start))
    .map(([postcode, index]) => toPlace(file.places[index], postcode));
  return [...main, ...more];
}

/**
 * Places for what is typed in the field: a postcode, (part of) a name, or both
 * as in an address ("8005 Zürich", "Wil SG", "Zürich Oerlikon").
 */
export function searchPlaces(file: PlacesFile, query: string, limit = 5): Place[] {
  const q = normalizePlaceName(query);
  if (!q) return [];
  if (/^\d+$/.test(q)) return placesAtPostcode(file, q).slice(0, limit);

  const [, postcode, name] = /^(\d{4}) (.+)$/.exec(q) ?? [];
  if (postcode) {
    const there = placesAtPostcode(file, postcode);
    const names = [name, ...shorterNames(name)].map(localName);
    const meant = there.filter((place) => {
      const own = normalizePlaceName(place.name);
      return own.startsWith(names[0]) || names.includes(own);
    });
    // Postcode and name do not belong together: show both, one is wrong.
    return (meant.length > 0 ? meant : [...searchPlaces(file, name), ...there]).slice(0, limit);
  }

  // "gen" is already the start of "genf", so Genève shows from there on.
  const viaOtherName = new Set(
    Object.entries(OTHER_NAMES)
      .filter(([other]) => other === q || (q.length >= 3 && other.startsWith(q)))
      .map(([, local]) => local)
  );
  if (PARTS[q]) viaOtherName.add(PARTS[q]);
  const exact: number[] = [];
  const starts: number[] = [];
  const contains: number[] = [];
  file.places.forEach((row, i) => {
    const name = normalizePlaceName(row[1]);
    if (isNamed(row, q, name) || viaOtherName.has(name)) exact.push(i);
    else if (name.startsWith(q)) starts.push(i);
    else if (name.includes(` ${q}`)) contains.push(i);
  });
  const found = [...exact, ...starts, ...contains];
  if (found.length === 0) {
    // "Chur GR", "Zürich Oerlikon": a whole name with something behind it.
    for (const shorter of shorterNames(q)) {
      const rest = q.slice(shorter.length + 1).toUpperCase();
      const rows = file.places.flatMap((r, i) => (isNamed(r, localName(shorter)) ? [i] : []));
      const inCanton = rows.filter((i) => file.places[i][2] === rest);
      found.push(...(inCanton.length > 0 ? inCanton : rows));
      if (found.length > 0) break;
    }
  }
  return found.slice(0, limit).map((i) => namedPlace(file, file.places[i]));
}

/**
 * The place somebody typed without choosing it from the list ("Chur", "genf",
 * "7000"); null when it could be more than one, or none.
 */
export function placeAsTyped(file: PlacesFile, query: string): Place | null {
  const matches = searchPlaces(file, query);
  if (matches.length < 2) return matches[0] ?? null;
  const q = normalizePlaceName(query);
  const local = localName(q);
  const exact = matches.filter((m) => m.postcode === q || normalizePlaceName(m.name) === local);
  return exact.length === 1 ? exact[0] : null;
}

/** What a place field was left with, when nothing was chosen from its list. */
export type TypedPlace =
  | {
      is: "place";
      place: Place;
      /** What to save: the place's name, with the district if one was written ("Zürich Seefeld"). */
      name: string;
    }
  /** The list has more than one for it. */
  | { is: "several" }
  /** Not in the directory (abroad, a hamlet): taken as written, its canton is asked. */
  | { is: "own"; postcode: string; name: string }
  /** No name in it. */
  | { is: "nothing" };

/** Postcode and name as they stand in the field. */
function splitTyped(typed: string): { postcode: string; name: string } {
  const [, postcode = "", rest = ""] = /^\s*(\d{4}(?!\d))?([\s\S]*)$/.exec(typed) ?? [];
  return { postcode, name: rest.replace(/^[\s,]+/, "").trim() };
}

/** The directory's name, unless what was typed says more than it. */
function nameAsTyped(place: Place, typed: string): string {
  const { name } = splitTyped(typed);
  const known = normalizePlaceName(place.name);
  const said = normalizePlaceName(name);
  const more = said.startsWith(`${known} `) && said !== `${known} ${place.canton.toLowerCase()}`;
  return more ? name : place.name;
}

/** `file` is null when the directory could not be loaded: then every name is taken. */
export function readTyped(file: PlacesFile | null, typed: string): TypedPlace {
  const place = file && placeAsTyped(file, typed);
  if (place) return { is: "place", place, name: nameAsTyped(place, typed) };
  if (file && searchPlaces(file, typed).length > 1) return { is: "several" };
  const { postcode, name } = splitTyped(typed);
  return /\p{L}/u.test(name) ? { is: "own", postcode, name } : { is: "nothing" };
}

/** Main place of each canton, for addresses that name no known locality. */
const CANTON_CAPITALS: Record<string, string> = {
  AG: "Aarau", AI: "Appenzell", AR: "Herisau", BE: "Bern", BL: "Liestal",
  BS: "Basel", FR: "Fribourg", GE: "Genève", GL: "Glarus", GR: "Chur",
  JU: "Delémont", LU: "Luzern", NE: "Neuchâtel", NW: "Stans", OW: "Sarnen",
  SG: "St. Gallen", SH: "Schaffhausen", SO: "Solothurn", SZ: "Schwyz",
  TG: "Frauenfeld", TI: "Bellinzona", UR: "Altdorf UR", VD: "Lausanne",
  VS: "Sion", ZG: "Zug", ZH: "Zürich",
};

/**
 * The place meant by a city people typed into a profile or a shoot, together
 * with its canton: "8005 Zürich", "Genf", "Davos". `exact` is false when only
 * the canton is known and its main place stands in.
 */
export function resolvePlace(
  file: PlacesFile,
  city: string | null,
  canton: string | null
): { place: Place; exact: boolean } | null {
  const name = normalizePlaceName((city ?? "").replace(/\d+/g, " ").split(/[,/(]/)[0]);
  if (name) {
    const local = localName(name);
    const rows = canton ? file.places.filter((r) => r[2] === canton) : file.places;
    const found =
      rows.find((r) => normalizePlaceName(r[1]) === local) ??
      // "Klosters" -> "Klosters Dorf", "Zürich Oerlikon" -> "Zürich"; without
      // the canton that would be a guess.
      (canton
        ? (rows.find((r) => normalizePlaceName(r[1]).startsWith(`${local} `)) ??
          rows.find((r) => shorterNames(name).some((shorter) => isNamed(r, localName(shorter)))))
        : undefined);
    if (found) return { place: namedPlace(file, found), exact: true };
  }
  const capital = canton ? CANTON_CAPITALS[canton] : undefined;
  const row = capital && file.places.find((r) => r[1] === capital && r[2] === canton);
  return row ? { place: namedPlace(file, row), exact: false } : null;
}

type Coordinates = Pick<Place, "east" | "north">;

/** Distance as the crow flies, in kilometres. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  return Math.hypot(a.east - b.east, a.north - b.north);
}

/** The canton to name beside a place; empty where the name says it ("Rapperswil BE"). */
export function cantonBeside(name: string, canton: string): string {
  return name.endsWith(` ${canton}`) ? "" : canton;
}

/** "in Chur", "à Sion", "au Locle", "aux Breuleux". */
export function atPlace(name: string, locale: string): string {
  if (locale !== "fr") return `in ${name}`;
  if (name.startsWith("Le ")) return `au ${name.slice(3)}`;
  if (name.startsWith("Les ")) return `aux ${name.slice(4)}`;
  return `à ${name}`;
}

import { describe, expect, it } from "vitest";
import {
  atPlace,
  cantonBeside,
  distanceKm,
  placeAsTyped,
  resolvePlace,
  searchPlaces,
  type PlacesFile,
} from "@/lib/swiss-places";
import placesJson from "./places.json";
import { CANTONS } from "@/lib/validation/photographer";

const file = placesJson as unknown as PlacesFile;
const names = (q: string) => searchPlaces(file, q).map((p) => p.name);

describe("searchPlaces", () => {
  it("ignores case, accents and punctuation", () => {
    expect(names("zuri")[0]).toBe("Zürich");
    expect(names("GENEVE")[0]).toBe("Genève");
    expect(names("st gallen")[0]).toBe("St. Gallen");
    expect(names("la chaux")).toContain("La Chaux-de-Fonds");
  });

  it("finds a word inside a name", () => {
    expect(names("moritz")).toContain("St. Moritz");
  });

  it("knows the names from the other language regions, while typing too", () => {
    expect(names("Genf")[0]).toBe("Genève");
    expect(names("Sitten")[0]).toBe("Sion");
    expect(names("neuenb")[0]).toBe("Neuchâtel");
    expect(names("Lucerne")[0]).toBe("Luzern");
    expect(names("Coire")[0]).toBe("Chur");
  });

  it("finds every postcode, not only the main one of a city", () => {
    expect(searchPlaces(file, "3920")[0]).toMatchObject({ name: "Zermatt", canton: "VS" });
    for (const [postcode, name] of [["8005", "Zürich"], ["3011", "Bern"], ["4051", "Basel"]]) {
      expect(searchPlaces(file, postcode)).toEqual([expect.objectContaining({ postcode, name })]);
    }
  });

  it("returns at most five, and nothing for nonsense or blanks", () => {
    expect(names("a")).toHaveLength(5);
    expect(names("xyzxyz")).toEqual([]);
    expect(names("  ")).toEqual([]);
  });
});

describe("resolvePlace", () => {
  const name = (city: string | null, canton: string | null) => {
    const r = resolvePlace(file, city, canton);
    return r && [r.place.name, r.exact];
  };

  it("reads a city as people type it", () => {
    expect(name("Zizers", "GR")).toEqual(["Zizers", true]);
    expect(name("8005 Zürich", "ZH")).toEqual(["Zürich", true]);
    expect(name("Zürich, Schweiz", "ZH")).toEqual(["Zürich", true]);
    expect(name("Genf", "GE")).toEqual(["Genève", true]);
    expect(name("Davos", "GR")).toEqual(["Davos Platz", true]);
    expect(name("chur", null)).toEqual(["Chur", true]);
  });

  it("falls back to the canton's main place, and says so", () => {
    expect(name("Irgendwo", "VS")).toEqual(["Sion", false]);
    expect(name(null, "UR")).toEqual(["Altdorf UR", false]);
  });

  it("has a main place for every canton", () => {
    for (const canton of CANTONS) expect(resolvePlace(file, null, canton), canton).not.toBeNull();
  });

  it("gives up without a city and a canton", () => {
    expect(name(null, null)).toBeNull();
    expect(name("Paris", null)).toBeNull();
  });
});

describe("placeAsTyped", () => {
  const typed = (query: string) => placeAsTyped(file, query);

  it("takes a full name or postcode, also in another language", () => {
    expect(typed("chur")?.canton).toBe("GR");
    expect(typed(" Genf ")?.name).toBe("Genève");
    expect(typed("3920")?.name).toBe("Zermatt");
    expect(typed("8005")).toMatchObject({ name: "Zürich", postcode: "8005" });
  });

  it("takes the only place that fits, and nothing when several do", () => {
    expect(typed("Zermat")?.name).toBe("Zermatt");
    expect(typed("Buchs")).toBeNull();
    expect(typed("La Cibourg")).toBeNull();
    expect(typed("Paris")).toBeNull();
    expect(typed("")).toBeNull();
  });

  it("says when a name leaves the postcode open", () => {
    expect(typed("Zürich")?.severalPostcodes).toBe(true);
    expect(typed("8005")?.severalPostcodes).toBeUndefined();
    expect(typed("Chur")?.severalPostcodes).toBeUndefined();
  });
});

describe("places.json", () => {
  it("keeps every place on the picture", () => {
    for (const [, name, , x, y] of file.places) {
      expect(x > 0 && x < 1e4 && y > 0 && y < 1e4, name).toBe(true);
    }
  });

  it("measures distances in kilometres", () => {
    const [bern, zurich] = ["Bern", "Zürich"].map((n) => searchPlaces(file, n)[0]);
    expect(distanceKm(bern, zurich)).toBeGreaterThan(90);
    expect(distanceKm(bern, zurich)).toBeLessThan(100);
  });
});

describe("atPlace", () => {
  it("contracts the French article", () => {
    expect(atPlace("Sion", "fr")).toBe("à Sion");
    expect(atPlace("Le Locle", "fr")).toBe("au Locle");
    expect(atPlace("Les Breuleux", "fr")).toBe("aux Breuleux");
    expect(atPlace("Le Locle", "de")).toBe("in Le Locle");
  });
});

describe("cantonBeside", () => {
  it("does not say the canton twice", () => {
    expect(cantonBeside("Rapperswil BE", "BE")).toBe("");
    expect(cantonBeside("Chur", "GR")).toBe("GR");
  });
});

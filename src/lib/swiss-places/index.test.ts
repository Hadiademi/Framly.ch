import { describe, expect, it } from "vitest";
import {
  atPlace,
  cantonBeside,
  distanceKm,
  placeAsTyped,
  readTyped,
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

  it("puts places that have the name with their canton before longer names", () => {
    expect(names("Wil").slice(0, 2).sort()).toEqual(["Wil AG", "Wil SG"]);
    expect(names("Rapperswil").sort()).toEqual(["Rapperswil BE", "Rapperswil SG"]);
  });

  it("reads postcode and name together, as in an address", () => {
    expect(searchPlaces(file, "8005 Zürich")).toEqual([
      expect.objectContaining({ postcode: "8005", name: "Zürich" }),
    ]);
    expect(searchPlaces(file, "8050 Zürich Oerlikon")).toEqual([
      expect.objectContaining({ postcode: "8050", name: "Zürich" }),
    ]);
    // They do not belong together: both are offered.
    expect(names("3920 Chur")).toEqual(expect.arrayContaining(["Chur", "Zermatt"]));
  });

  it("knows merged municipalities, districts and a canton behind the name", () => {
    expect(names("Zürich Oerlikon")).toEqual(["Zürich"]);
    expect(names("Oerlikon")).toEqual(["Zürich"]);
    expect(names("Rapperswil-Jona")).toEqual(["Rapperswil SG"]);
    expect(names("Illnau-Effretikon")).toEqual(["Illnau"]);
    expect(names("Brig-Glis")).toEqual(["Brig"]);
    expect(names("Glarus Nord")).toEqual(["Näfels"]);
    expect(names("Glarus Süd")).toEqual(["Schwanden GL"]);
    expect(names("Val-de-Ruz")).toEqual(["Cernier"]);
    expect(names("Val-de-Travers")).toEqual(["Couvet"]);
    expect(names("Chur GR")).toEqual(["Chur"]);
    expect(names("altst")[0]).toMatch(/^Altst/);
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

  it("knows a merged municipality or a district by its place", () => {
    expect(name("Rapperswil-Jona", "SG")).toEqual(["Rapperswil SG", true]);
    expect(name("Zürich Oerlikon", "ZH")).toEqual(["Zürich", true]);
    expect(name("Oerlikon", "ZH")).toEqual(["Zürich", true]);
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
    expect(typed("8005 Zürich")).toMatchObject({ name: "Zürich", postcode: "8005" });
    expect(typed("Rapperswil-Jona")?.name).toBe("Rapperswil SG");
    expect(typed("3920 Chur")).toBeNull();
    expect(typed("Buchs")).toBeNull();
    expect(typed("Wil")).toBeNull();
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

describe("readTyped", () => {
  it("takes the place when it is clear which one", () => {
    expect(readTyped(file, "8005 Zürich")).toMatchObject({ is: "place", place: { postcode: "8005" } });
    expect(readTyped(file, "Wil")).toEqual({ is: "several" });
  });

  it("keeps the district somebody wrote, and nothing the place says itself", () => {
    const saved = (typed: string) => {
      const read = readTyped(file, typed);
      return read.is === "place" ? [read.name, read.place.canton] : read.is;
    };
    expect(saved("Zürich Seefeld")).toEqual(["Zürich Seefeld", "ZH"]);
    expect(saved("8008 Zürich Seefeld")).toEqual(["Zürich Seefeld", "ZH"]);
    expect(saved("zürich")).toEqual(["Zürich", "ZH"]);
    expect(saved("Chur GR")).toEqual(["Chur", "GR"]);
    expect(saved("Genf")).toEqual(["Genève", "GE"]);
    // On the map it is still the town.
    expect(resolvePlace(file, "Zürich Seefeld", "ZH")).toMatchObject({
      exact: true,
      place: { name: "Zürich" },
    });
  });

  it("keeps what the directory does not know, postcode and name apart", () => {
    expect(readTyped(file, "9490 Vaduz")).toEqual({ is: "own", postcode: "9490", name: "Vaduz" });
    expect(readTyped(file, " Konstanz ")).toEqual({ is: "own", postcode: "", name: "Konstanz" });
    expect(readTyped(file, "78462 Konstanz")).toEqual({
      is: "own",
      postcode: "",
      name: "78462 Konstanz",
    });
  });

  it("takes any name when the directory could not be loaded", () => {
    expect(readTyped(null, "8005 Zürich")).toEqual({ is: "own", postcode: "8005", name: "Zürich" });
  });

  it("finds nothing in blanks and numbers", () => {
    expect(readTyped(file, "  ")).toEqual({ is: "nothing" });
    expect(readTyped(file, "9999")).toEqual({ is: "nothing" });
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

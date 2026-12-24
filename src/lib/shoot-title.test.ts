import { describe, expect, it } from "vitest";
import { autoShootTitle, resolveShootTitle } from "./shoot-title";

describe("resolveShootTitle", () => {
  it("uses the auto title when empty or missing", () => {
    expect(resolveShootTitle("", "Hochzeit in Zürich")).toBe("Hochzeit in Zürich");
    expect(resolveShootTitle(undefined, "Hochzeit in Zürich")).toBe("Hochzeit in Zürich");
    expect(resolveShootTitle("   ", " Hochzeit in Zürich ")).toBe("Hochzeit in Zürich");
  });
  it("keeps a typed title, trimmed", () => {
    expect(resolveShootTitle("  Mein Shoot ", "x")).toBe("Mein Shoot");
  });
  it("cuts a long auto title to 120", () => {
    expect(resolveShootTitle("", "a".repeat(200))).toHaveLength(120);
  });
});

describe("autoShootTitle", () => {
  const messages: Record<string, string> = {
    "createShoot.autoTitle": "{type} {at}",
    "createShoot.autoTitleOther": "Auftrag {at}",
    "shoot.types.wedding": "Hochzeit",
  };
  const t = (key: string, values: Record<string, string> = {}) =>
    messages[key].replace(/\{(\w+)\}/g, (_, name: string) => values[name]);

  it("names the type and the place, with the article French needs", () => {
    expect(autoShootTitle(t, "de", "wedding", " Chur ")).toBe("Hochzeit in Chur");
    expect(autoShootTitle(t, "fr", "wedding", "Le Locle")).toBe("Hochzeit au Locle");
  });
  it("says nothing about a type that is none", () => {
    expect(autoShootTitle(t, "de", "other", "Chur")).toBe("Auftrag in Chur");
  });
});

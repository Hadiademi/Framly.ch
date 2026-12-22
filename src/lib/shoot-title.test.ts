import { describe, expect, it } from "vitest";
import { resolveShootTitle } from "./shoot-title";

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

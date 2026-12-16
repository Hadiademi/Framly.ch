import { describe, expect, it } from "vitest";
import { isLandingIndexable, isProfileIndexable } from "./seo-indexing";

describe("isLandingIndexable", () => {
  it("keeps a canton page with no photographer out of the index", () => {
    expect(isLandingIndexable(0)).toBe(false);
  });

  it("keeps a canton page with a single photographer out of the index", () => {
    expect(isLandingIndexable(1)).toBe(false);
  });

  it("indexes a canton page as soon as there are two to compare", () => {
    expect(isLandingIndexable(2)).toBe(true);
  });
});

describe("isProfileIndexable", () => {
  it("keeps a profile with neither text nor photos out of the index", () => {
    expect(isProfileIndexable({ bio: null, portfolioCount: 0 })).toBe(false);
  });

  it("treats a whitespace-only bio as no text", () => {
    expect(isProfileIndexable({ bio: "  \n ", portfolioCount: 0 })).toBe(false);
  });

  it("indexes a profile that has only text", () => {
    expect(isProfileIndexable({ bio: "Fotograf aus Bern", portfolioCount: 0 })).toBe(true);
  });

  it("indexes a profile that has only photos", () => {
    expect(isProfileIndexable({ bio: null, portfolioCount: 1 })).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import {
  compareByDefaultRank,
  type DirectoryEntry,
} from "@/lib/photographer-directory";

type Rank = Pick<
  DirectoryEntry,
  "effective_tier" | "rating" | "verification_status"
> & { profile: { display_name: string } };

const base: Rank = {
  effective_tier: "free",
  rating: { avg: 0, count: 0 },
  verification_status: "pending",
  profile: { display_name: "M" },
};
const make = (o: Partial<Rank>): Rank => ({ ...base, ...o });

describe("compareByDefaultRank", () => {
  it("puts the higher tier first, even against a better rating", () => {
    const a = make({ effective_tier: "standard" });
    const b = make({ effective_tier: "basic", rating: { avg: 5, count: 99 } });
    expect(compareByDefaultRank(a, b)).toBeLessThan(0);
    expect(compareByDefaultRank(b, a)).toBeGreaterThan(0);
  });

  it("then the better rating", () => {
    const a = make({ rating: { avg: 4.8, count: 1 } });
    const b = make({ rating: { avg: 4.2, count: 50 } });
    expect(compareByDefaultRank(a, b)).toBeLessThan(0);
  });

  it("then more reviews", () => {
    const a = make({ rating: { avg: 4, count: 9 } });
    const b = make({ rating: { avg: 4, count: 3 } });
    expect(compareByDefaultRank(a, b)).toBeLessThan(0);
  });

  it("then verified before unverified", () => {
    const a = make({ verification_status: "verified" });
    expect(compareByDefaultRank(a, make({}))).toBeLessThan(0);
  });

  it("finally by name", () => {
    const a = make({ profile: { display_name: "Anna" } });
    const b = make({ profile: { display_name: "Zoe" } });
    expect(compareByDefaultRank(a, b)).toBeLessThan(0);
    expect(compareByDefaultRank(a, a)).toBe(0);
  });
});

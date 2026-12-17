import { describe, expect, it } from "vitest";
import type { DirectoryEntry } from "@/lib/photographer-directory";
import { pickOfTheDay, selectLandingPhotographers } from "@/lib/landing-photographers";

function entry(
  id: string,
  o: {
    name?: string;
    cover?: string | null;
    tier?: DirectoryEntry["effective_tier"];
    avg?: number;
  } = {}
): DirectoryEntry {
  return {
    profile_id: id,
    specialties: null,
    coverage_cantons: null,
    hourly_rate_chf: null,
    verification_status: "pending",
    disciplines: null,
    cover_path: o.cover ?? null,
    profile: {
      id,
      display_name: o.name ?? id,
      city: null,
      canton: null,
      avatar_url: null,
      is_suspended: false,
      created_at: "2026-01-01T00:00:00Z",
    },
    rating: { avg: o.avg ?? 0, count: o.avg ? 1 : 0 },
    effective_tier: o.tier ?? "free",
  };
}

describe("selectLandingPhotographers", () => {
  it("keeps the directory's default ranking", () => {
    const list = [
      entry("a", { cover: "a.jpg" }),
      entry("b", { cover: "b.jpg", tier: "premium" }),
      entry("c", { cover: "c.jpg", avg: 4.5 }),
    ];
    const out = selectLandingPhotographers(list, new Map());
    expect(out.map((x) => x.entry.profile_id)).toEqual(["b", "c", "a"]);
  });

  it("skips photographers without any picture", () => {
    const list = [entry("a"), entry("b", { cover: "b.jpg" }), entry("c")];
    const out = selectLandingPhotographers(
      list,
      new Map([["c", "c-first.jpg"]])
    );
    expect(out.map((x) => x.entry.profile_id)).toEqual(["b", "c"]);
  });

  it("prefers cover_path over the first portfolio image", () => {
    const list = [entry("a", { cover: "cover.jpg" }), entry("b")];
    const out = selectLandingPhotographers(
      list,
      new Map([
        ["a", "portfolio-a.jpg"],
        ["b", "portfolio-b.jpg"],
      ])
    );
    expect(out.map((x) => x.coverPath)).toEqual(["cover.jpg", "portfolio-b.jpg"]);
  });

  it("does not mutate the input array", () => {
    const list = [
      entry("a", { cover: "a.jpg" }),
      entry("b", { cover: "b.jpg", tier: "premium" }),
    ];
    const copy = [...list];
    selectLandingPhotographers(list, new Map());
    expect(list).toEqual(copy);
    expect(list.map((x) => x.profile_id)).toEqual(["a", "b"]);
  });
});

describe("pickOfTheDay", () => {
  const list = [{ id: "c" }, { id: "a" }, { id: "b" }];
  const day = (n: number) => new Date(Date.UTC(2026, 11, 17 + n, 12));

  it("gives everyone one day before anyone gets a second", () => {
    const round = [0, 1, 2].map((n) => pickOfTheDay(list, day(n))!.id);
    expect([...round].sort()).toEqual(["a", "b", "c"]);
    expect(pickOfTheDay(list, day(3))!.id).toBe(round[0]);
  });

  it("stays the same all day and changes at midnight in Zurich", () => {
    const first = pickOfTheDay(list, new Date("2026-12-16T23:00:00Z")); // 00:00 Zurich
    expect(pickOfTheDay(list, new Date("2026-12-17T22:59:59Z"))).toBe(first); // 23:59:59
    expect(pickOfTheDay(list, new Date("2026-12-17T23:00:00Z"))).not.toBe(first);
  });

  it("does not depend on the ranking and leaves the list alone", () => {
    const ranked = [{ id: "b" }, { id: "c" }, { id: "a" }];
    expect(pickOfTheDay(ranked, day(0))!.id).toBe(pickOfTheDay(list, day(0))!.id);
    expect(list.map((x) => x.id)).toEqual(["c", "a", "b"]);
  });

  it("copes with nobody and with one person", () => {
    expect(pickOfTheDay([], day(0))).toBeNull();
    expect(pickOfTheDay([{ id: "a" }], day(5))!.id).toBe("a");
  });
});

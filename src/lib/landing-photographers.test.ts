import { describe, expect, it } from "vitest";
import type { DirectoryEntry } from "@/lib/photographer-directory";
import { selectLandingPhotographers } from "@/lib/landing-photographers";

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
    const out = selectLandingPhotographers(list, new Map(), 6);
    expect(out.map((x) => x.entry.profile_id)).toEqual(["b", "c", "a"]);
  });

  it("skips photographers without any picture", () => {
    const list = [entry("a"), entry("b", { cover: "b.jpg" }), entry("c")];
    const out = selectLandingPhotographers(
      list,
      new Map([["c", "c-first.jpg"]]),
      6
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
      ]),
      6
    );
    expect(out.map((x) => x.coverPath)).toEqual(["cover.jpg", "portfolio-b.jpg"]);
  });

  it("applies the limit after dropping the picture-less ones", () => {
    const list = [
      entry("a"),
      entry("b", { cover: "b.jpg" }),
      entry("c", { cover: "c.jpg" }),
      entry("d", { cover: "d.jpg" }),
    ];
    const out = selectLandingPhotographers(list, new Map(), 2);
    expect(out.map((x) => x.entry.profile_id)).toEqual(["b", "c"]);
  });

  it("does not mutate the input array", () => {
    const list = [
      entry("a", { cover: "a.jpg" }),
      entry("b", { cover: "b.jpg", tier: "premium" }),
    ];
    const copy = [...list];
    selectLandingPhotographers(list, new Map(), 6);
    expect(list).toEqual(copy);
    expect(list.map((x) => x.profile_id)).toEqual(["a", "b"]);
  });
});

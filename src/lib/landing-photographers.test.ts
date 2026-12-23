import { describe, expect, it } from "vitest";
import type { DirectoryEntry } from "@/lib/photographer-directory";
import { selectLandingPhotographers, selectTypePhotos } from "@/lib/landing-photographers";
import { LANDING_TYPES, PHOTOGRAPHER_PICKS, TYPE_PICKS } from "@/lib/landing/picks";

function entry(
  id: string,
  o: {
    name?: string;
    cover?: string | null;
    tier?: DirectoryEntry["effective_tier"];
    avg?: number;
    specialties?: string[];
  } = {}
): DirectoryEntry {
  return {
    profile_id: id,
    specialties: o.specialties ?? null,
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

/** Each id with these photos, or with one first photo of its own. */
const portfolios = (all: Record<string, string[]>) => new Map(Object.entries(all));
const firsts = (...ids: string[]) =>
  portfolios(Object.fromEntries(ids.map((id) => [id, [`${id}-first.jpg`, `${id}-second.jpg`]])));

describe("selectLandingPhotographers", () => {
  it("keeps the directory's default ranking", () => {
    const list = [entry("a"), entry("b", { tier: "premium" }), entry("c", { avg: 4.5 })];
    const out = selectLandingPhotographers(list, firsts("a", "b", "c"));
    expect(out.map((x) => x.entry.profile_id)).toEqual(["b", "c", "a"]);
  });

  it("uses the first portfolio photo, not the cover", () => {
    const list = [entry("a", { cover: "banner.jpg" })];
    const [a] = selectLandingPhotographers(list, firsts("a"));
    expect(a).toMatchObject({ print: "a-first.jpg", wall: "a-first.jpg", focus: null });
  });

  it("skips photographers without portfolio photos, even with a cover", () => {
    const list = [entry("a", { cover: "banner.jpg" }), entry("b"), entry("c")];
    const out = selectLandingPhotographers(list, firsts("c"));
    expect(out.map((x) => x.entry.profile_id)).toEqual(["c"]);
  });

  it("prefers Framly's pick, but only while that photo is in the portfolio", () => {
    const [id, pick] = Object.entries(PHOTOGRAPHER_PICKS).find(([, p]) => p.focus)!;
    const online = selectLandingPhotographers(
      [entry(id)],
      portfolios({ [id]: ["other.jpg", pick.wall, pick.print] })
    )[0];
    expect(online).toMatchObject({ print: pick.print, focus: pick.focus, wall: pick.wall });
    const removed = selectLandingPhotographers([entry(id)], portfolios({ [id]: ["other.jpg"] }))[0];
    expect(removed).toMatchObject({ print: "other.jpg", focus: null, wall: "other.jpg" });
  });

  it("does not mutate the input array", () => {
    const list = [entry("a"), entry("b", { tier: "premium" })];
    selectLandingPhotographers(list, firsts("a", "b"));
    expect(list.map((x) => x.profile_id)).toEqual(["a", "b"]);
  });
});

describe("selectTypePhotos", () => {
  const { photographerId, paths } = TYPE_PICKS.wedding;

  it("shows the picked photos of a listed photographer", () => {
    const out = selectTypePhotos([entry(photographerId)], portfolios({ [photographerId]: ["x.jpg", ...paths] }));
    expect(out).toEqual([
      expect.objectContaining({ type: "wedding", paths }),
    ]);
  });

  it("drops a deleted photo and keeps the other one", () => {
    const out = selectTypePhotos([entry(photographerId)], portfolios({ [photographerId]: [paths[1]] }));
    expect(out[0].paths).toEqual([paths[1]]);
  });

  it("falls back to the specialist when the pick is gone or its owner is not listed", () => {
    const list = [
      entry("all", { specialties: ["portrait", "wedding", "event"], tier: "premium" }),
      entry("only", { specialties: ["wedding"] }),
      entry("nophoto", { specialties: ["wedding"], tier: "premium" }),
    ];
    const out = selectTypePhotos(list, firsts("all", "only"));
    expect(out.map((x) => [x.type, x.entry.profile_id, x.paths])).toEqual([
      ["wedding", "only", ["only-first.jpg"]],
      ["portrait", "all", ["all-first.jpg"]],
      ["event", "all", ["all-first.jpg"]],
    ]);
  });

  it("leaves out what nobody offers", () => {
    expect(selectTypePhotos([], new Map())).toEqual([]);
  });

  it("only picks photos from the photographer's own folder", () => {
    for (const type of LANDING_TYPES) {
      const pick = TYPE_PICKS[type];
      for (const path of pick.paths) expect(path.startsWith(`${pick.photographerId}/`)).toBe(true);
    }
    for (const [id, pick] of Object.entries(PHOTOGRAPHER_PICKS)) {
      expect(pick.print.startsWith(`${id}/`) && pick.wall.startsWith(`${id}/`)).toBe(true);
    }
  });
});

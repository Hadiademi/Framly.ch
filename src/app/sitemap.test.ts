import { beforeEach, describe, expect, it, vi } from "vitest";

const { getActiveCantonTypeCombos, hasPublicOpenShoots, captureError, tables } = vi.hoisted(() => ({
  getActiveCantonTypeCombos: vi.fn(),
  hasPublicOpenShoots: vi.fn(),
  captureError: vi.fn(),
  tables: {} as Record<string, unknown[]>,
}));
vi.mock("@/lib/photographer-landing-combos", () => ({ getActiveCantonTypeCombos }));
vi.mock("@/lib/open-shoots", () => ({ hasPublicOpenShoots }));
vi.mock("@/lib/observability", () => ({ captureError }));
// Every filter returns the same chain; awaiting it yields the table's rows.
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        then: (resolve: (r: unknown) => void) => resolve({ data: tables[table] ?? [], error: null }),
      };
      for (const m of ["select", "eq", "gte", "order", "limit", "range"]) chain[m] = () => chain;
      return chain;
    },
  }),
}));

import sitemap from "./sitemap";
import { UNLISTED_PHOTOGRAPHER_IDS } from "@/lib/unlisted-photographers";

const FULL = "11111111-1111-4111-8111-111111111111";
const PHOTOS_ONLY = "22222222-2222-4222-8222-222222222222";
const EMPTY = "33333333-3333-4333-8333-333333333333";
const SHOOT = "44444444-4444-4444-8444-444444444444";

async function paths() {
  return (await sitemap()).map((e) => new URL(e.url).pathname);
}

describe("sitemap", () => {
  beforeEach(() => {
    captureError.mockReset();
    getActiveCantonTypeCombos.mockResolvedValue([
      { canton: "ZH", type: "portrait", count: 7 },
      { canton: "BE", type: "wedding", count: 2 },
      { canton: "JU", type: "sport", count: 1 },
    ]);
    hasPublicOpenShoots.mockResolvedValue(true);
    tables.profiles = [
      { id: FULL, bio: "Fotografin aus Zürich", portfolio_images: [{ id: "a" }] },
      { id: PHOTOS_ONLY, bio: null, portfolio_images: [{ id: "b" }] },
      { id: EMPTY, bio: null, portfolio_images: [] },
    ];
    tables.shoots = [{ id: SHOOT, created_at: "2026-12-01T10:00:00Z" }];
  });

  it("never lists a client's shoot, even while it is open", async () => {
    const all = await paths();
    expect(all.filter((p) => /\/shoots\/.+/.test(p))).toEqual([]);
  });

  it("lists canton pages with two or more photographers in all three languages", async () => {
    const all = await paths();
    for (const l of ["de", "fr", "en"]) {
      expect(all).toContain(`/${l}/photographers/ZH/portrait`);
      expect(all).toContain(`/${l}/photographers/BE/wedding`);
    }
  });

  it("leaves out canton pages with a single photographer", async () => {
    expect((await paths()).filter((p) => p.includes("/JU/"))).toEqual([]);
  });

  it("lists profiles with text or photos and leaves out empty ones", async () => {
    const all = await paths();
    expect(all).toContain(`/de/photographers/${FULL}`);
    expect(all).toContain(`/de/photographers/${PHOTOS_ONLY}`);
    expect(all.filter((p) => p.includes(EMPTY))).toEqual([]);
  });

  it("leaves out an unlisted profile even when it has content", async () => {
    const [unlisted] = UNLISTED_PHOTOGRAPHER_IDS;
    tables.profiles = [{ id: unlisted, bio: "Test", portfolio_images: [{ id: "c" }] }];
    expect((await paths()).filter((p) => p.includes(unlisted))).toEqual([]);
  });

  it("lists no sign-in, sign-up or account page", async () => {
    const account =
      /^\/(de|fr|en)\/(login|register|forgot-password|reset-password|home|profile|messages|notifications|my-shoots|my-bids|onboarding|admin)(\/|$)/;
    expect((await paths()).filter((p) => account.test(p))).toEqual([]);
  });

  it("lists the shoots browse page while there are open shoots", async () => {
    expect(await paths()).toContain("/de/shoots");
  });

  it("leaves out the shoots browse page while it is empty", async () => {
    hasPublicOpenShoots.mockResolvedValue(false);
    const all = await paths();
    expect(all).not.toContain("/de/shoots");
    expect(all).toContain("/de/photographers");
  });
});

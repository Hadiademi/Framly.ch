import { beforeEach, describe, expect, it, vi } from "vitest";

const { tables } = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]> }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
// Every filter returns the same chain; awaiting it yields the table's rows.
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        then: (resolve: (r: unknown) => void) => resolve({ data: tables[table] ?? [], error: null }),
      };
      for (const m of ["select", "eq", "in", "contains", "ilike", "order", "limit"])
        chain[m] = () => chain;
      return chain;
    },
  }),
}));

import { UNLISTED_PHOTOGRAPHER_IDS } from "./unlisted-photographers";
import { getDirectoryBaseList } from "./photographer-directory";
import { getActiveCantonTypeCombos } from "./photographer-landing-combos";
import { searchSuggestions } from "./actions/search";

const [UNLISTED] = UNLISTED_PHOTOGRAPHER_IDS;
const LISTED = "11111111-1111-4111-8111-111111111111";

describe("unlisted photographers", () => {
  beforeEach(() => {
    tables.profiles = [LISTED, UNLISTED].map((id) => ({
      id,
      display_name: id === LISTED ? "Anna Listed" : "Anna Unlisted",
      city: null,
      is_suspended: false,
      created_at: "2026-01-01T00:00:00Z",
    }));
    tables.photographer_details = [LISTED, UNLISTED].map((profile_id) => ({
      profile_id,
      specialties: ["wedding"],
      coverage_cantons: ["TI"],
    }));
  });

  it("do not appear in the public directory", async () => {
    const list = await getDirectoryBaseList({});
    expect(list.map((x) => x.profile_id)).toEqual([LISTED]);
  });

  it("do not count towards a canton page", async () => {
    expect(await getActiveCantonTypeCombos()).toEqual([{ canton: "TI", type: "wedding", count: 1 }]);
  });

  it("are not suggested by the search box", async () => {
    const { photographers } = await searchSuggestions("Anna");
    expect(photographers.map((p) => p.id)).toEqual([LISTED]);
  });
});

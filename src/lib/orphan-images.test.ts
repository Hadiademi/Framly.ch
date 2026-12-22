import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findOrphans, readReferences, SOURCES, toObjectPath } from "../../scripts/clean-orphan-images.mjs";

// scripts/clean-orphan-images.mjs deletes files for good, so what counts as
// "unused" is pinned here.
const NOW = Date.parse("2026-12-22T12:00:00Z");
const OLD = "2026-12-01T00:00:00Z";
const file = (p: string, createdAt: string | null = OLD) => ({ path: p, createdAt });

describe("findOrphans", () => {
  it("keeps every referenced file and returns the rest", () => {
    const result = findOrphans(
      "portfolio",
      [file("u1/a.jpg"), file("u1/cover/b.jpg"), file("u1/gone.jpg")],
      ["u1/a.jpg", "u1/cover/b.jpg"],
      NOW
    );
    expect(result).toEqual({ orphans: ["u1/gone.jpg"], tooNew: 0, missing: 0 });
  });

  it("a reference stored as a full URL also keeps its file", () => {
    const url = "https://x.supabase.co/storage/v1/object/public/avatars/u1/my%20face.jpg?v=2";
    expect(findOrphans("avatars", [file("u1/my face.jpg")], [url], NOW).orphans).toEqual([]);
  });

  it("files younger than 24 h or without a date are never returned", () => {
    const files = [file("u1/new.jpg", "2026-12-22T00:00:00Z"), file("u1/odd.jpg", null)];
    expect(findOrphans("avatars", files, [], NOW)).toEqual({ orphans: [], tooNew: 2, missing: 0 });
  });

  it("reports references whose file is missing", () => {
    expect(findOrphans("avatars", [], ["u1/lost.jpg"], NOW).missing).toBe(1);
  });
});

describe("readReferences", () => {
  // Behaves like PostgREST: at most `cap` rows per request, by key.
  function fakeTable(rows: { id: string; p: string }[], cap: number, afterPage?: () => void) {
    return {
      from: () => {
        let after = "";
        const query = {
          select: () => query,
          not: () => query,
          order: () => query,
          limit: () => query,
          gt: (_key: string, value: string) => ((after = value), query),
          then: (resolve: (v: unknown) => void) => {
            const data = rows.filter((r) => r.id > after).slice(0, cap);
            afterPage?.();
            resolve({ data, error: null });
          },
        };
        return query;
      },
    };
  }
  const rows = () =>
    Array.from({ length: 1500 }, (_, i) => ({ id: String(i).padStart(5, "0"), p: `u/${i}.jpg` }));

  it("reads every row, also when the server returns fewer than asked", async () => {
    expect(await readReferences(fakeTable(rows(), 400), ["t", "p", "id"])).toHaveLength(1500);
  });

  it("a row deleted between two pages hides no other row", async () => {
    const table = rows();
    let pages = 0;
    const db = fakeTable(table, 1000, () => {
      if (pages++ === 0) table.shift();
    });
    expect(await readReferences(db, ["t", "p", "id"])).toContain("u/1000.jpg");
  });
});

describe("toObjectPath", () => {
  it("ignores pictures hosted elsewhere", () => {
    expect(toObjectPath("avatars", "https://lh3.googleusercontent.com/a/xyz")).toBeNull();
  });
});

// A new column that points into a bucket but is unknown to the script would
// make its files look unused.
it("every column holding a storage path is listed in SOURCES", () => {
  const dir = path.resolve(__dirname, "../../supabase/migrations");
  const sql = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), "utf8")).join("\n");
  const columns = new Set(
    [...sql.matchAll(/^\s*(?:add column (?:if not exists )?)?(\w*(?:_path|avatar_url|image_url|photo_url))\s+text\b/gim)].map((m) => m[1])
  );
  const known = new Set(Object.values(SOURCES).flat().map((source) => source[1]));
  // Chat photos (messages.image_path) are not touched by the script.
  expect([...columns].filter((c) => !known.has(c))).toEqual(["image_path"]);
  expect(columns.size).toBe(known.size + 1);
});

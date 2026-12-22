import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findOrphans, SOURCES, toObjectPath } from "../../scripts/clean-orphan-images.mjs";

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

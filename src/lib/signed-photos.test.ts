import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => Promise<unknown>, key: string[]) => async () => {
    const k = JSON.stringify(key);
    if (!store.has(k)) store.set(k, await fn());
    return store.get(k);
  },
}));

import { signForViewer } from "./signed-photos";

let token = 0;
const createSignedUrls = vi.fn();
const supabase = { storage: { from: () => ({ createSignedUrls }) } } as never;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T10:00:00Z") });
  store.clear();
  createSignedUrls.mockReset().mockImplementation(async (paths: string[]) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://x/${path}?token=${++token}` })),
    error: null,
  }));
});

describe("signForViewer", () => {
  it("hands out the same address again, so that caches can use it", async () => {
    const first = await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"]);
    const second = await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"]);
    expect(second).toEqual(first);
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
  });

  it("never gives one person the address signed for another", async () => {
    const mine = await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"]);
    const theirs = await signForViewer(supabase, "shoot-refs", "u2", ["a.jpg"]);
    expect(theirs.get("a.jpg")).not.toBe(mine.get("a.jpg"));
  });

  it("signs anew before an address runs out", async () => {
    const first = await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"]);
    vi.advanceTimersByTime(46 * 60 * 1000);
    const later = await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"]);
    expect(later.get("a.jpg")).not.toBe(first.get("a.jpg"));
  });

  it("goes on without photos when signing fails, and tries again next time", async () => {
    createSignedUrls.mockResolvedValueOnce({ data: null, error: new Error("down") });
    expect((await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"])).size).toBe(0);
    expect((await signForViewer(supabase, "shoot-refs", "u1", ["a.jpg"])).size).toBe(1);
  });

  it("asks for nothing without paths", async () => {
    expect((await signForViewer(supabase, "shoot-refs", "u1", [])).size).toBe(0);
    expect(createSignedUrls).not.toHaveBeenCalled();
  });
});

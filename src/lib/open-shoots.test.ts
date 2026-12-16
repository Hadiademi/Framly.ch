import { beforeEach, describe, expect, it, vi } from "vitest";

const { createPublicClient, captureError } = vi.hoisted(() => ({
  createPublicClient: vi.fn(),
  captureError: vi.fn(),
}));
vi.mock("@/lib/supabase/public", () => ({ createPublicClient }));
vi.mock("@/lib/observability", () => ({ captureError }));
// Outside Next there is no incremental cache; run the loader directly.
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

import { hasPublicOpenShoots } from "./open-shoots";

const gte = vi.fn();

function clientReturning(result: { count: number | null; error: unknown }) {
  gte.mockResolvedValue(result);
  return { from: () => ({ select: () => ({ eq: () => ({ gte }) }) }) };
}

describe("hasPublicOpenShoots", () => {
  beforeEach(() => {
    createPublicClient.mockReset();
    captureError.mockReset();
    gte.mockReset();
  });

  it("is false when the browse list would be empty", async () => {
    createPublicClient.mockReturnValue(clientReturning({ count: 0, error: null }));
    expect(await hasPublicOpenShoots()).toBe(false);
  });

  it("is true with at least one upcoming open shoot", async () => {
    createPublicClient.mockReturnValue(clientReturning({ count: 1, error: null }));
    expect(await hasPublicOpenShoots()).toBe(true);
  });

  it("counts only shoots whose date has not passed, like the browse page", async () => {
    createPublicClient.mockReturnValue(clientReturning({ count: 0, error: null }));
    await hasPublicOpenShoots();
    expect(gte).toHaveBeenCalledWith("shoot_date", new Date().toISOString().slice(0, 10));
  });

  it("stays indexable and reports when the count cannot be read", async () => {
    const error = { message: "timeout" };
    createPublicClient.mockReturnValue(clientReturning({ count: null, error }));
    expect(await hasPublicOpenShoots()).toBe(true);
    expect(captureError).toHaveBeenCalledWith(error, { scope: "seo.openShoots" });
  });
});

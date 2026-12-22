import { beforeEach, describe, expect, it, vi } from "vitest";

// Replacing or removing an image deletes its file. Every cached page that
// links to the old file must therefore be dropped at once, not served stale
// one more time (that would be a broken picture).
const { createClient, revalidateTag, getSessionUser, getProfile } = vi.hoisted(() => ({
  createClient: vi.fn(),
  revalidateTag: vi.fn(),
  getSessionUser: vi.fn(),
  getProfile: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSessionUser, getProfile }));
vi.mock("@/lib/stripe", () => ({ getStripe: vi.fn() }));
vi.mock("@/lib/observability", () => ({ captureError: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag }));

import { removeCover, removePortfolioImage, setCoverImage } from "./photographer";
import { removeAvatar, uploadAvatar } from "./profile";

const calls: string[] = [];
const row = {
  id: "img-1",
  storage_path: "u1/old.jpg",
  cover_path: "u1/old.jpg",
  avatar_url: "u1/old.jpg",
};

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  getSessionUser.mockResolvedValue({ id: "u1" });
  getProfile.mockResolvedValue({ id: "u1", role: "photographer" });
  revalidateTag.mockImplementation((tag: string, profile: unknown) => {
    calls.push(`${tag} ${JSON.stringify(profile)}`);
  });
  // Every query of these actions: a chain that ends in the row or in success.
  const query: Record<string, unknown> = {
    then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
    maybeSingle: async () => ({ data: row, error: null }),
    single: async () => ({ data: row, error: null }),
  };
  for (const name of ["select", "eq", "update", "delete"]) query[name] = () => query;
  createClient.mockResolvedValue({
    from: () => query,
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async (paths: string[]) => {
          calls.push(`remove ${paths.join(",")}`);
          return { data: [{}], error: null };
        },
        getPublicUrl: () => ({ data: { publicUrl: "https://x/new.jpg" } }),
      }),
    },
  });
});

const upload = () => {
  const data = new FormData();
  data.append("file", new File([new Uint8Array([1])], "a.png", { type: "image/png" }));
  return data;
};

describe("a deleted image file", () => {
  it.each([
    ["uploadAvatar", () => uploadAvatar(upload())],
    ["removeAvatar", () => removeAvatar()],
    ["setCoverImage", () => setCoverImage(upload())],
    ["removeCover", () => removeCover()],
    ["removePortfolioImage", () => removePortfolioImage("img-1")],
  ])("%s drops the profile and directory caches right after it", async (_name, act) => {
    await expect(act()).resolves.toMatchObject({ ok: true });
    expect(calls).toEqual([
      "remove u1/old.jpg",
      'photographer:u1 {"expire":0}',
      'photographers-directory {"expire":0}',
    ]);
  });
});

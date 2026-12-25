import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const HOST = "https://abc.supabase.co";
let isPublicImage: (src: string) => boolean;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", HOST);
  vi.resetModules();
  ({ isPublicImage } = await import("./public-image"));
});
afterAll(() => vi.unstubAllEnvs());

describe("isPublicImage", () => {
  it("is true for our own public buckets", () => {
    expect(isPublicImage(`${HOST}/storage/v1/object/public/avatars/u1/a.jpg`)).toBe(true);
  });

  it("is false for signed private photos", () => {
    expect(isPublicImage(`${HOST}/storage/v1/object/sign/shoot-refs/u1/a.jpg?token=x`)).toBe(false);
  });

  it("is false for other hosts and for pictures that only exist in the browser", () => {
    expect(isPublicImage("https://lh3.googleusercontent.com/a/x=s96-c")).toBe(false);
    expect(isPublicImage("https://xyz.supabase.co/storage/v1/object/public/portfolio/a.jpg")).toBe(false);
    expect(isPublicImage("blob:https://framly.ch/1")).toBe(false);
  });
});

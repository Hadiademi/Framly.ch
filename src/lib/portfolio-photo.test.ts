import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPreview } from "./portfolio-photo";
import { photoSource } from "./photo-source";

const PHOTO = "https://db.example.ch/storage/v1/object/public/portfolio/a/1.jpg";

function answer(bytes: number, type = "image/webp", status = 200) {
  return {
    ok: status < 400,
    status,
    headers: new Headers({ "content-type": type }),
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  } as Response;
}

describe("fetchPreview", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://framly.ch");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fetchMock.mockReset();
  });

  it("is the photo in 16 px, ready to stand in the page", async () => {
    fetchMock.mockResolvedValue(answer(90));
    expect(await fetchPreview(PHOTO)).toMatch(/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      `https://framly.ch/_next/image?url=${encodeURIComponent(PHOTO)}&w=16&q=75`
    );
  });

  it("is left out when there is none, it is another format or too large", async () => {
    fetchMock.mockResolvedValueOnce(answer(90, "image/webp", 400));
    expect(await fetchPreview(PHOTO)).toBeNull();
    fetchMock.mockResolvedValueOnce(answer(90, "image/jpeg"));
    expect(await fetchPreview(PHOTO)).toBeNull();
    fetchMock.mockResolvedValueOnce(answer(801));
    expect(await fetchPreview(PHOTO)).toBeNull();
  });
});

it("a preview that took too long is asked for again, not remembered as missing", async () => {
  const busy = vi.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValue(answer(0, "text/html", 503));
  vi.stubGlobal("fetch", busy);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://framly.ch");
  await expect(fetchPreview(PHOTO)).rejects.toThrow("timeout");
  await expect(fetchPreview(PHOTO)).rejects.toThrow("503");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("photoSource", () => {
  const photo = { src: PHOTO, width: 4000, height: 3000 };

  it("gives the preview the photo's own shape", () => {
    expect(photoSource({ ...photo, preview: "data:image/webp;base64,AA==" })).toEqual({
      src: { ...photo, blurDataURL: "data:image/webp;base64,AA==", blurWidth: 16, blurHeight: 12 },
      placeholder: "blur",
    });
  });

  it("is only the photo when there is no preview", () => {
    expect(photoSource({ ...photo, preview: null })).toEqual({ src: photo });
  });
});

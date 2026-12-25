import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPreview } from "./portfolio-photo";
import { previewStyle } from "./preview-style";

const PHOTO = "https://db.example.ch/storage/v1/object/public/portfolio/a/1.jpg";

function answer(bytes: number, type = "image/webp", ok = true) {
  return {
    ok,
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
    const preview = await fetchPreview(PHOTO);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      `https://framly.ch/_next/image?url=${encodeURIComponent(PHOTO)}&w=16&q=75`
    );
    expect(previewStyle(preview, "cover")?.backgroundImage).toBe(`url("${preview}")`);
  });

  it("is left out when it cannot be had, is another format or too large", async () => {
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await fetchPreview(PHOTO)).toBeNull();
    fetchMock.mockResolvedValueOnce(answer(90, "image/webp", false));
    expect(await fetchPreview(PHOTO)).toBeNull();
    fetchMock.mockResolvedValueOnce(answer(90, "image/jpeg"));
    expect(await fetchPreview(PHOTO)).toBeNull();
    fetchMock.mockResolvedValueOnce(answer(801));
    expect(await fetchPreview(PHOTO)).toBeNull();
  });
});

describe("previewStyle", () => {
  it("draws nothing without a preview, or with anything that is not one", () => {
    expect(previewStyle(null, "cover")).toBeUndefined();
    expect(previewStyle('data:image/webp;base64,AA"),url(https://evil.example/x', "cover")).toBeUndefined();
    expect(previewStyle("https://evil.example/x.webp", "cover")).toBeUndefined();
  });
});

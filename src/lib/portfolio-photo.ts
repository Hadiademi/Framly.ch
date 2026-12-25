import { unstable_cache } from "next/cache";
import { readImageSize, type ImageSize } from "@/lib/image-size";
import { createPublicClient } from "@/lib/supabase/public";

/** A photo with its size, so the page can keep its shape before it loads. */
export type StoredPhoto = ImageSize & {
  src: string;
  /** The photo in 16 px, as a data URL: what stands there until it has loaded. */
  preview?: string | null;
};

/** Shape used when a photo's size cannot be read; the photo is then cropped to it. */
export const FALLBACK_SIZE: ImageSize = { width: 3, height: 2 };

/** Reads a stored photo's size from its first bytes. Throws when it cannot. */
export async function fetchPhotoSize(url: string): Promise<ImageSize> {
  // The header nearly always fits in 64 KB; some cameras put more before it.
  for (const last of [65_535, 1_048_575]) {
    const res = await fetch(url, {
      headers: { Range: `bytes=0-${last}` },
      signal: AbortSignal.timeout(4_000),
      cache: "no-store",
    });
    if (!res.ok) break;
    const size = readImageSize(new Uint8Array(await res.arrayBuffer()));
    if (size) return size;
  }
  throw new Error("image size unreadable");
}

/**
 * Size of a stored photo. A photo's URL never gets another content (every
 * upload has a new name), so an answer is kept for good; a failure is not.
 */
const readStoredSize = unstable_cache(fetchPhotoSize, ["portfolio-photo-size"], {
  revalidate: false,
});

/** A preview is a few hundred bytes; it goes into the page twice, so never more. */
const MAX_PREVIEW_BYTES = 800;

/**
 * The photo in 16 px from our own image optimizer; null when there is none to
 * be had. Throws when it only took too long or the optimizer was too busy: the
 * next visit then finds it.
 */
export async function fetchPreview(src: string): Promise<string | null> {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) return null;
  const res = await fetch(`${site}/_next/image?url=${encodeURIComponent(src)}&w=16&q=75`, {
    headers: { Accept: "image/webp" },
    signal: AbortSignal.timeout(1_500),
    cache: "no-store",
  });
  if (res.status === 429 || res.status >= 500) throw new Error(`preview: ${res.status}`);
  if (!res.ok || res.headers.get("content-type") !== "image/webp") return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_PREVIEW_BYTES) return null;
  return `data:image/webp;base64,${bytes.toString("base64")}`;
}

/** Kept for a day, then renewed in the background. */
const readPreview = unstable_cache(fetchPreview, ["portfolio-photo-preview"], {
  revalidate: 86_400,
});

/** A photo from the public `portfolio` bucket, by the path stored for it. */
export async function getStoredPhoto(path: string): Promise<StoredPhoto> {
  // A path is what its photographer wrote into the row. Only files in our own
  // storage are read here, never an address someone else chose.
  if (/^https?:\/\//.test(path)) return { src: path, ...FALLBACK_SIZE };
  const src = createPublicClient().storage.from("portfolio").getPublicUrl(path).data.publicUrl;
  const [size, preview] = await Promise.all([
    readStoredSize(src).catch(() => FALLBACK_SIZE),
    readPreview(src).catch(() => null),
  ]);
  return { src, ...size, preview };
}

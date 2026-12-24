import { unstable_cache } from "next/cache";
import { readImageSize, type ImageSize } from "@/lib/image-size";
import { createPublicClient } from "@/lib/supabase/public";

/** A photo with its size, so the page can keep its shape before it loads. */
export type StoredPhoto = ImageSize & { src: string };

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

/** A photo from the public `portfolio` bucket, by the path stored for it. */
export async function getStoredPhoto(path: string): Promise<StoredPhoto> {
  // A path is what its photographer wrote into the row. Only files in our own
  // storage are read here, never an address someone else chose.
  if (/^https?:\/\//.test(path)) return { src: path, ...FALLBACK_SIZE };
  const src = createPublicClient().storage.from("portfolio").getPublicUrl(path).data.publicUrl;
  return { src, ...(await readStoredSize(src).catch(() => FALLBACK_SIZE)) };
}

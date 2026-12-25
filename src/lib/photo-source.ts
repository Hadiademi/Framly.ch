import type { ImageProps } from "next/image";
import type { StoredPhoto } from "@/lib/portfolio-photo";

/** Width of a preview (lib/portfolio-photo.ts). */
const PREVIEW_WIDTH = 16;

/**
 * What next/image needs of a stored photo: its address, its shape, and its
 * preview, which stands there softly blurred until the photo has loaded.
 */
export function photoSource({
  src,
  width,
  height,
  preview,
}: StoredPhoto): Pick<ImageProps, "src" | "placeholder"> {
  if (!preview) return { src: { src, width, height } };
  return {
    src: {
      src,
      width,
      height,
      blurDataURL: preview,
      blurWidth: PREVIEW_WIDTH,
      blurHeight: Math.max(1, Math.round((PREVIEW_WIDTH * height) / width)),
    },
    placeholder: "blur",
  };
}

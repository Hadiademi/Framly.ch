import type { CSSProperties } from "react";

/**
 * A photo's preview behind the photo itself, cropped the same way. Stretched
 * from 16 px it is a soft blur of the same colours; the photo covers it.
 */
export function previewStyle(
  preview: string | null | undefined,
  fit: "cover" | "contain"
): CSSProperties | undefined {
  // Only ever our own encoding (lib/portfolio-photo.ts), nothing that could end the url().
  if (!preview || !/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(preview)) return undefined;
  return {
    backgroundImage: `url("${preview}")`,
    backgroundSize: fit,
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundOrigin: "content-box",
  };
}

import Image from "next/image";
import type { LandingPhoto } from "@/lib/landing-photographers";
import { previewStyle } from "@/lib/preview-style";

/**
 * A portfolio photo at the size the layout needs, never larger than stored.
 * Until it has loaded its preview stands there, so a list is never full of
 * empty boxes.
 */
export function Photo({
  photo,
  alt,
  sizes,
  className,
  style,
  eager = false,
}: {
  photo: LandingPhoto;
  alt: string;
  sizes: string;
  className?: string;
  style?: React.CSSProperties;
  eager?: boolean;
}) {
  return (
    <Image
      src={photo.src}
      alt={alt}
      width={photo.width}
      height={photo.height}
      sizes={sizes}
      className={className}
      style={{ ...previewStyle(photo.preview, "cover"), ...style }}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
    />
  );
}

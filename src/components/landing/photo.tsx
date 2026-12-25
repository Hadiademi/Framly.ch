import Image from "next/image";
import type { LandingPhoto } from "@/lib/landing-photographers";
import { photoSource } from "@/lib/photo-source";
import { isOwnImage } from "@/lib/public-image";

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
      {...photoSource(photo)}
      alt={alt}
      unoptimized={!isOwnImage(photo.src)}
      sizes={sizes}
      className={className}
      style={style}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
    />
  );
}

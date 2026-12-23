import Image from "next/image";
import type { LandingPhoto } from "@/lib/landing-photographers";

/** A portfolio photo at the size the layout needs, never larger than stored. */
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
      style={style}
      loading={eager ? "eager" : "lazy"}
      // Local Supabase answers on http://127.0.0.1, which Next refuses to fetch.
      unoptimized={photo.src.startsWith("http://")}
    />
  );
}

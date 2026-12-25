"use client";

import { useState } from "react";
import Image from "next/image";
import { initials as toInitials } from "@/lib/name";
import { isPublicImage } from "@/lib/public-image";

/**
 * Round avatar with a graceful fallback: if the image is missing or fails to
 * load (deleted file, network error), it falls back to the person's initials
 * instead of a broken-image glyph. Use everywhere a user image appears.
 */
export function Avatar({
  name,
  src,
  size = 48,
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = !!src && !failed;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink text-paper ${className}`}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <Image
          src={src}
          alt={name}
          width={size}
          height={size}
          sizes={`${size}px`}
          unoptimized={!isPublicImage(src)}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className="font-medium"
          style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}
        >
          {toInitials(name)}
        </span>
      )}
    </span>
  );
}

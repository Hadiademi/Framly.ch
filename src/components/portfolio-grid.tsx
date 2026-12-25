"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FigurePhoto, figureProps, photoRatio, PhotoWall } from "@/components/kit/photos";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import type { StoredPhoto } from "@/lib/portfolio-photo";

/** All photos of a photographer in their own shape; one tap shows them large, one after the other. */
export function PortfolioGrid({
  photos,
  name,
}: {
  photos: (StoredPhoto & { id: string; caption: string | null })[];
  name: string;
}) {
  const t = useTranslations("kit");
  const [at, setAt] = useState<number | null>(null);
  const one = photos.length === 1;
  const altOf = (caption: string | null) => caption ?? t("photoBy", { name });

  return (
    <>
      <PhotoWall
        height={one ? 620 : 420}
        heightSmall={230}
        few={photos.length < 3}
        style={{ gap: "clamp(12px, 1.7vw, 24px)" }}
      >
        {photos.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            data-testid="portfolio-photo"
            onClick={() => setAt(i)}
            {...figureProps(photo)}
          >
            <FigurePhoto
              photo={photo}
              alt={altOf(photo.caption)}
              sizes={
                photoRatio(photo) > 1
                  ? "(max-width: 999px) 94vw, 52vw"
                  : "(max-width: 999px) 60vw, 32vw"
              }
              eager={i < 3}
            />
          </button>
        ))}
      </PhotoWall>
      {at !== null ? (
        <ImageLightbox
          src={photos[at].src}
          preview={photos[at].preview}
          nextSrc={photos[(at + 1) % photos.length].src}
          alt={altOf(photos[at].caption)}
          caption={photos[at].caption ?? name}
          steps={
            one
              ? undefined
              : {
                  at,
                  of: photos.length,
                  go: (by) => setAt((at + by + photos.length) % photos.length),
                }
          }
          onClose={() => setAt(null)}
        />
      ) : null}
    </>
  );
}

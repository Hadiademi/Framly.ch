"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FigurePhoto, figureProps, PhotoWall } from "@/components/kit/photos";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import type { ShootRef } from "@/lib/shoot-refs";

/** The photos a client added to a shoot; each opens in full size. */
export function RefPhotos({ photos }: { photos: ShootRef[] }) {
  const t = useTranslations("shootDetail");
  const [open, setOpen] = useState<number | null>(null);
  const of = photos.length;

  return (
    <>
      <PhotoWall height={300} few={of < 3}>
        {photos.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            aria-label={t("openPhoto", { n: i + 1, count: of })}
            onClick={() => setOpen(i)}
            {...figureProps(photo)}
          >
            <FigurePhoto photo={photo} alt="" sizes="(max-width: 999px) 60vw, 34vw" />
          </button>
        ))}
      </PhotoWall>
      {open !== null ? (
        <ImageLightbox
          photo={photos[open].src}
          steps={
            of > 1 ? { at: open, of, go: (by) => setOpen((open + by + of) % of) } : undefined
          }
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

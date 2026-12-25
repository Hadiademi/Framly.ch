"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Photo } from "@/components/landing/photo";
import { Fact } from "@/components/kit/rows";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { removeCover, setCoverImage } from "@/lib/actions/photographer";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import { RemoveLink } from "./portrait-row";
import s from "./profile.module.css";
import { UploadLink } from "./upload-link";

/**
 * The image that stands in while there are no photos. With photos, the first
 * of them is the cover, so an older image can only be taken away.
 */
export function CoverRow({ cover, hasPhotos }: { cover: StoredPhoto | null; hasPhotos: boolean }) {
  const t = useTranslations("profile");
  const tKit = useTranslations("kit");
  const tToast = useTranslations("toast");
  const [shown, setShown] = useState(false);
  if (hasPhotos && !cover) return null;

  return (
    <Fact
      label={t("coverTitle")}
      end={
        hasPhotos ? (
          <RemoveLink remove={removeCover} of={t("coverTitle")} />
        ) : (
          <UploadLink
            label={cover ? tKit("edit") : t("upload")}
            of={t("coverTitle")}
            send={setCoverImage}
            said={tToast("coverUpdated")}
          />
        )
      }
    >
      {t(hasPhotos ? "coverReplaced" : "coverUntil")}
      {cover ? (
        <button
          type="button"
          className={s.cover}
          aria-label={t("viewPhoto")}
          onClick={() => setShown(true)}
        >
          <Photo photo={cover} alt="" sizes="200px" />
        </button>
      ) : null}
      {cover && !hasPhotos ? (
        <span className="block">
          <RemoveLink remove={removeCover} of={t("coverTitle")} />
        </span>
      ) : null}
      {shown && cover ? (
        <ImageLightbox
          src={cover.src}
          preview={cover.preview}
          alt={t("coverTitle")}
          onClose={() => setShown(false)}
        />
      ) : null}
    </Fact>
  );
}

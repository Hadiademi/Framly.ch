"use client";

import { useTranslations } from "next-intl";
import { fieldLabelClass } from "@/components/kit/field";
import { linkClass } from "@/components/kit/text";
import { MAX_DRAFT_PHOTOS } from "@/lib/shoot-draft";
import s from "./shoot-form.module.css";

/** The client's own pictures of the style they want; up to six. */
export function ReferencePhotos({
  urls,
  onAdd,
  onRemove,
}: {
  urls: string[];
  onAdd: (files: FileList | null) => void;
  onRemove: (url: string) => void;
}) {
  const t = useTranslations("createShoot");
  return (
    <div role="group" aria-label={t("fieldReferences")}>
      <p className={fieldLabelClass}>{t("fieldReferences")}</p>
      <div className={s.references}>
        {urls.map((url, i) => (
          <figure key={url}>
            {/* A file of this device: nothing for next/image to make smaller. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" data-testid="shoot-ref-image" width={104} height={104} />
            <button
              type="button"
              onClick={() => onRemove(url)}
              aria-label={t("removePhoto", { number: i + 1 })}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </figure>
        ))}
        {urls.length < MAX_DRAFT_PHOTOS ? (
          <label className={`${linkClass} ${s.add}`}>
            {t("addPhotos")}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              data-testid="shoot-references-input"
              onChange={(e) => {
                onAdd(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        ) : null}
      </div>
      <p className="pt-2 text-[15px] leading-[22px] text-mute">
        {t("referencesHint", { max: MAX_DRAFT_PHOTOS })}
      </p>
    </div>
  );
}

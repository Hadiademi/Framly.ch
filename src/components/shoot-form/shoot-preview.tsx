"use client";

import { useWatch, type Control } from "react-hook-form";
import { useLocale, useTranslations } from "next-intl";
import { whoClass } from "@/components/kit/photos";
import { ShootPicture } from "@/components/kit/shoot-picture";
import { budgetText, reliefText, whenText } from "@/components/kit/words";
import type { CreateShootInput } from "@/lib/validation/shoot";
import type { Located } from "./use-located";
import s from "./shoot-form.module.css";

/** The shoot as it will stand in the photographers' list, while it is written. */
export function ShootPreview({
  control,
  autoTitle,
  located,
  photoUrl,
  mayAddPhotos = false,
}: {
  control: Control<CreateShootInput>;
  autoTitle: string;
  located: Located;
  /** The first of the client's own photos. */
  photoUrl?: string | null;
  /** The form around has a field for them. */
  mayAddPhotos?: boolean;
}) {
  const t = useTranslations("createShoot");
  const tKit = useTranslations("kit");
  const locale = useLocale();
  const [title, city, shootDate, startTime, hours, unclear, min, max] = useWatch({
    control,
    name: [
      "title",
      "locationCity",
      "shootDate",
      "startTime",
      "durationHours",
      "budgetUnclear",
      "budgetMinChf",
      "budgetMaxChf",
    ],
  });

  const when = shootDate
    ? whenText(tKit, locale, { shoot_date: shootDate, start_time: startTime || null })
    : null;
  // Half a budget is still being typed; the line waits for the other half.
  const budget = unclear
    ? budgetText(tKit, null, null)
    : min && max
      ? budgetText(tKit, min, max)
      : null;
  const facts = [hours ? tKit("hours", { hours }) : null, budget].filter(Boolean).join(", ");

  return (
    <div className={s.preview} data-testid="shoot-preview">
      <div className={s.previewPicture}>
        <ShootPicture
          url={photoUrl}
          place={located?.place ?? null}
          label={city ? reliefText(tKit, city) : undefined}
          sizes="(max-width: 999px) 100vw, 45vw"
          zoom={1900}
          large
        />
      </div>
      <p className={whoClass}>{title?.trim() || autoTitle}</p>
      <p className="text-mute">{[city, when].filter(Boolean).join(", ")}</p>
      {facts ? <p className="text-mute">{facts}</p> : null}
      <p className="pt-3.5 text-[15px] leading-[22px] text-mute">
        {t("previewNote")}
        {mayAddPhotos && !photoUrl ? ` ${t("previewAdd")}` : null}
      </p>
    </div>
  );
}

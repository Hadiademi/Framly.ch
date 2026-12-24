"use client";

import { useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Photo } from "@/components/landing/photo";
import { wordClass, wordsClass } from "@/components/kit/choice";
import type { ShootForm } from "@/components/shoot-form/form";
import { Link } from "@/i18n/navigation";
import type { LandingTypePhotos } from "@/lib/landing-photographers";
import { usualHours } from "@/lib/usual-hours";
import { SHOOT_TYPES } from "@/lib/validation/photographer";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import s from "@/components/shoot-form/shoot-form.module.css";

/** Two photos only fit side by side when both are upright. */
function sideBySide({ photos }: LandingTypePhotos) {
  return photos.every((p) => p.width < p.height) ? photos.slice(0, 2) : photos.slice(0, 1);
}

/** What the shoot is, in big words, with a photographer's photos of it. */
export function TypeStep({
  form: { control, setValue, errors },
  types,
}: {
  form: ShootForm;
  types: LandingTypePhotos[];
}) {
  const t = useTranslations("createShoot");
  const tShoot = useTranslations("shoot");
  const tLanding = useTranslations("landing");
  const validationMessage = useValidationMessage();
  const [chosen, hours] = useWatch({ control, name: ["type", "durationHours"] });
  // Before a choice the first photos stand there; family and "something else"
  // have none.
  const example = chosen ? types.find((x) => x.type === chosen) : types[0];
  const photos = example ? sideBySide(example) : [];

  function choose(type: (typeof SHOOT_TYPES)[number]) {
    // The duration follows the type for as long as nobody has set it.
    if (hours === usualHours(chosen)) setValue("durationHours", usualHours(type));
    setValue("type", type, { shouldValidate: true });
  }

  return (
    <div className={s.type}>
      <div>
        <div className={wordsClass} role="group" aria-label={tLanding("typesLabel")}>
          {SHOOT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              className={wordClass}
              data-testid={`shoot-type-${type}`}
              aria-pressed={type === chosen}
              onClick={() => choose(type)}
            >
              {type === "other" ? t("otherType") : tShoot(`types.${type}`)}
              <span aria-hidden="true">.</span>
            </button>
          ))}
        </div>
        {errors.type ? (
          <p role="alert" className="pt-3 text-accent">
            {validationMessage(errors.type)}
          </p>
        ) : (
          <p aria-live="polite" className={s.about}>
            {chosen ? tShoot(`typeDesc.${chosen}`) : null}
          </p>
        )}
      </div>
      {example ? (
        <div>
          <div className={s.photos}>
            {photos.map((photo, i) => (
              <Photo
                key={photo.src}
                photo={photo}
                alt={
                  i === 0
                    ? tLanding("typePhotoAlt", {
                        type: tShoot(`types.${example.type}`),
                        name: example.name,
                      })
                    : ""
                }
                sizes={
                  photos.length > 1
                    ? "(max-width: 999px) 50vw, 380px"
                    : "(max-width: 999px) 100vw, 60vw"
                }
                eager
              />
            ))}
          </div>
          <p className={s.credit}>
            {t.rich("photoCredit", {
              count: photos.length,
              name: example.name,
              link: (chunks) => (
                <Link href={`/photographers/${example.photographerId}`}>{chunks}</Link>
              ),
            })}
          </p>
        </div>
      ) : null}
    </div>
  );
}

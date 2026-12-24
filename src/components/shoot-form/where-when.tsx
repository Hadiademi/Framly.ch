"use client";

import { useRef, useState, type ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { MapDot, MapTag, MIDDLE, SwissMap } from "@/components/kit/map";
import { PlaceField } from "@/components/kit/place-field";
import { hourOf } from "@/lib/landing/sun";
import { cantonBeside, placeAsTyped, type Place } from "@/lib/swiss-places";
import { loadPlaces } from "@/lib/use-place-search";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import type { CreateShootInput } from "@/lib/validation/shoot";
import { DateField } from "./date-field";
import type { ShootForm } from "./form";
import { HourRelief } from "./hour-relief";
import { LightField } from "./light-field";
import type { Located } from "./use-located";
import s from "./shoot-form.module.css";

/** The months in which the light falls about as the relief shows it. */
const SUMMER = ["05", "06", "07", "08"];

/** Place, day and light, beside the map they are about. */
export function WhereWhen({
  form,
  located,
  children,
}: {
  form: ShootForm;
  located: Located;
  /** A field above these. */
  children?: ReactNode;
}) {
  const { control, setValue, clearErrors, errors } = form;
  const t = useTranslations("createShoot");
  const validationMessage = useValidationMessage();
  const [city, postcode, canton, shootDate, startTime] = useWatch({
    control,
    name: ["locationCity", "locationPostcode", "canton", "shootDate", "startTime"],
  });
  // Typed, but no place we know: it stays in the field, so it can be put right.
  const [typed, setTyped] = useState<{ text: string; unknown: boolean } | null>(null);
  const lastTyped = useRef("");

  function choose(place: Place) {
    lastTyped.current = "";
    setTyped(null);
    setValue("locationCity", place.name);
    setValue("locationPostcode", place.severalPostcodes ? "" : place.postcode);
    setValue("canton", place.canton as CreateShootInput["canton"]);
    clearErrors(["locationCity", "locationPostcode", "canton"]);
  }

  async function leave(text: string) {
    if (text === city) return;
    lastTyped.current = text;
    setTyped({ text, unknown: false });
    const places = await loadPlaces().catch(() => null);
    if (lastTyped.current !== text) return;
    const place = places && placeAsTyped(places, text);
    if (place) {
      choose(place);
    } else {
      setTyped({ text, unknown: text.trim() !== "" });
      setValue("locationCity", "");
      setValue("locationPostcode", "");
    }
  }

  const placeWrong =
    typed?.unknown || errors.locationCity || errors.locationPostcode || errors.canton;
  const place = located?.place ?? null;

  return (
    <div className={s.where}>
      <div className={s.fields}>
        {children}
        <PlaceField
          form
          testId="shoot-place"
          label={t("placeLabel")}
          shown={typed?.text ?? city ?? ""}
          onPick={choose}
          onLeave={(text) => void leave(text)}
          hint={
            city && !typed
              ? [postcode, city, cantonBeside(city, canton ?? "")].filter(Boolean).join(" ")
              : undefined
          }
          error={placeWrong ? t("placeMissing") : undefined}
        />
        <DateField
          value={shootDate}
          onChange={(day) => {
            setValue("shootDate", day);
            clearErrors("shootDate");
          }}
          error={validationMessage(errors.shootDate)}
        />
        <LightField
          value={startTime}
          summer={!shootDate || SUMMER.includes(shootDate.slice(5, 7))}
          onChange={(time) => setValue("startTime", time)}
        />
      </div>
      <SwissMap
        className={s.map}
        focus={place ?? MIDDLE}
        height={290}
        label={t("mapLabel")}
        picture={<HourRelief hour={startTime ? hourOf(startTime) : null} />}
      >
        {place && located?.exact ? (
          <>
            <MapDot place={place} kind="here" />
            <MapTag place={place}>{city}</MapTag>
          </>
        ) : null}
      </SwissMap>
    </div>
  );
}

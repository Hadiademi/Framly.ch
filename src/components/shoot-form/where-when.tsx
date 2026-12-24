"use client";

import { useRef, useState, type ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { MapDot, MapTag, MIDDLE, SwissMap } from "@/components/kit/map";
import { CantonField, PlaceField } from "@/components/kit/place-field";
import { hourOf } from "@/lib/landing/sun";
import { cantonBeside, readTyped, type Place } from "@/lib/swiss-places";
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
  const tKit = useTranslations("kit");
  const validationMessage = useValidationMessage();
  const [city, postcode, canton, shootDate, startTime] = useWatch({
    control,
    name: ["locationCity", "locationPostcode", "canton", "shootDate", "startTime"],
  });
  // Typed, but not a place yet: it stays in the field, so it can be put right.
  const [typed, setTyped] = useState<{ text: string; wrong?: "several" | "nothing" } | null>(
    null
  );
  // Not in the directory: taken as it was written, with the canton asked.
  const [own, setOwn] = useState(false);
  const lastTyped = useRef("");

  function fill(name: string, code: string, inCanton: string) {
    lastTyped.current = "";
    setTyped(null);
    setValue("locationCity", name);
    setValue("locationPostcode", code);
    setValue("canton", inCanton as CreateShootInput["canton"]);
    clearErrors(["locationCity", "locationPostcode", "canton"]);
  }

  function choose(place: Place, name = place.name) {
    setOwn(false);
    fill(name, place.severalPostcodes ? "" : place.postcode, place.canton);
  }

  async function leave(text: string) {
    lastTyped.current = text;
    if (text.trim() === (city ?? "")) return setTyped(null);
    setTyped({ text });
    const read = readTyped(await loadPlaces().catch(() => null), text);
    if (lastTyped.current !== text) return;
    if (read.is === "place") {
      choose(read.place, read.name);
    } else if (read.is === "own") {
      setOwn(true);
      fill(read.name, read.postcode, "");
    } else {
      setTyped({ text, wrong: text.trim() ? read.is : undefined });
      setValue("locationCity", "");
      setValue("locationPostcode", "");
    }
  }

  const placeMissing = errors.locationCity || errors.locationPostcode || (errors.canton && !city);
  const place = located?.place ?? null;
  // Also for a place from before, or from a draft, that the directory does not know.
  const asksCanton =
    !!city && !typed && (own || !!errors.canton || (located !== null && !located.exact));

  return (
    <div className={s.where}>
      <div className={s.fields}>
        {children}
        <PlaceField
          form
          testId="shoot-place"
          label={t("placeLabel")}
          shown={typed?.text ?? city ?? ""}
          onPick={(picked) => choose(picked)}
          onLeave={(text) => void leave(text)}
          hint={
            city && !typed
              ? [postcode, city, cantonBeside(city, canton ?? "")].filter(Boolean).join(" ")
              : undefined
          }
          error={
            typed?.wrong
              ? tKit(typed.wrong === "several" ? "placeSeveral" : "placeUnknown")
              : placeMissing
                ? t("placeMissing")
                : undefined
          }
        />
        {asksCanton ? (
          <CantonField
            place={city}
            value={canton ?? ""}
            testId="shoot-canton"
            missing={!!errors.canton}
            onPick={(picked) => {
              setOwn(true);
              setValue("canton", picked as CreateShootInput["canton"]);
              clearErrors("canton");
            }}
          />
        ) : null}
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

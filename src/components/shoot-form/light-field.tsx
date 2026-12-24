"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { fieldLabelClass, rangeClass } from "@/components/kit/field";
import { linkClass } from "@/components/kit/text";
import {
  clockAt,
  FIRST_HOUR,
  hourOf,
  LAST_HOUR,
  lightAt,
  RESTING_HOUR,
} from "@/lib/landing/sun";
import s from "./shoot-form.module.css";

/**
 * When the shoot begins, chosen by its light. Optional: until somebody moves
 * the slider the time is open, and it can be left open again.
 */
export function LightField({
  value,
  summer,
  onChange,
}: {
  /** "17:30", or empty while it is open. */
  value: string | undefined;
  /** The word for the light is only true around the longest days. */
  summer: boolean;
  onChange: (time: string) => void;
}) {
  const t = useTranslations("createShoot");
  const tLanding = useTranslations("landing");
  const id = useId();
  const hour = value ? hourOf(value) : RESTING_HOUR;
  const light = summer ? tLanding(`light.${lightAt(hour)}`) : null;

  return (
    <div>
      <label htmlFor={id} className={fieldLabelClass}>
        {t("timeLabel")}
      </label>
      <p className={s.clock} data-open={!value} aria-hidden="true">
        <span>{value || t("timeOpen")}</span>
        {value && light ? <span>{light}</span> : null}
      </p>
      <input
        id={id}
        type="range"
        data-testid="shoot-time"
        className={`${rangeClass} ${s.slider}`}
        data-open={!value}
        min={FIRST_HOUR}
        max={LAST_HOUR}
        step={0.25}
        value={hour}
        aria-valuetext={
          !value ? t("timeOpen") : light ? tLanding("hourValue", { time: value, light }) : value
        }
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(clockAt(Number(e.target.value)))}
        // A tap on the handle where it stands is a choice, too.
        onClick={() => {
          if (!value) onChange(clockAt(hour));
        }}
      />
      <p id={`${id}-hint`} className="text-[15px] leading-[22px] text-mute">
        {t("timeHint")}
      </p>
      {value ? (
        <button
          type="button"
          data-testid="shoot-time-open"
          className={linkClass}
          onClick={() => {
            onChange("");
            // This button goes away with the time.
            document.getElementById(id)?.focus();
          }}
        >
          {t("timeReset")}
        </button>
      ) : null}
    </div>
  );
}

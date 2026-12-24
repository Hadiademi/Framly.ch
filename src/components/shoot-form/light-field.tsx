"use client";

import { useId, useState } from "react";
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
import { parseClock } from "@/lib/parse-clock";
import s from "./shoot-form.module.css";

/**
 * When the shoot begins: typed, at any hour, or chosen by its light on the
 * line below. Optional: until then the time is open, and it can be left open
 * again.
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
  // As it is being typed; afterwards the field shows the time that was read.
  const [typing, setTyping] = useState<string | null>(null);
  const hour = value ? hourOf(value) : RESTING_HOUR;
  // The light is only known for the hours on the line.
  const known = summer && hour >= FIRST_HOUR && hour <= LAST_HOUR;
  const light = value && known ? tLanding(`light.${lightAt(hour)}`) : null;

  function type(text: string) {
    setTyping(text);
    const read = text.trim() ? parseClock(text) : "";
    if (read !== null) onChange(read);
  }

  return (
    <div>
      <label htmlFor={`${id}-clock`} className={fieldLabelClass}>
        {t("timeLabel")}
      </label>
      <div className={s.clock}>
        <input
          id={`${id}-clock`}
          data-testid="shoot-time-typed"
          inputMode="numeric"
          autoComplete="off"
          maxLength={9}
          value={typing ?? value ?? ""}
          placeholder={t("timeOpen")}
          aria-describedby={`${id}-hint`}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setTyping(null)}
        />
        {light ? <span aria-hidden="true">{light}</span> : null}
      </div>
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
        aria-label={t("timePull")}
        aria-valuetext={
          !value ? t("timeOpen") : light ? tLanding("hourValue", { time: value, light }) : value
        }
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

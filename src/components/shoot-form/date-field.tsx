"use client";

import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FieldFrame, inputClass } from "@/components/kit/field";
import { MonthGrid, monthOf } from "@/components/kit/month";
import { formatLongDate, zurichDayKey } from "@/lib/format";
import s from "./shoot-form.module.css";

/** A day, written out; opens a calendar below it. Past days cannot be chosen. */
export function DateField({
  value,
  onChange,
  error,
}: {
  /** YYYY-MM-DD, or empty. */
  value: string | undefined;
  onChange: (isoDate: string) => void;
  error?: string | null;
}) {
  const t = useTranslations("createShoot");
  const locale = useLocale();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  // The month shown; null while the calendar is closed.
  const [month, setMonth] = useState<string | null>(null);

  function close() {
    setMonth(null);
    button.current?.focus();
  }

  const today = () => zurichDayKey(new Date().toISOString());

  const closeOnEscape = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") close();
  };

  return (
    <FieldFrame id={id} labelId={`${id}-label`} label={t("fieldDate")} error={error}>
      <button
        ref={button}
        id={id}
        type="button"
        data-testid="shoot-date"
        data-invalid={error ? true : undefined}
        data-empty={!value}
        aria-labelledby={`${id}-label ${id}`}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-expanded={month !== null}
        aria-controls={`${id}-calendar`}
        className={`${inputClass} ${s.date}`}
        onClick={() => setMonth(month === null ? monthOf(value || today()) : null)}
        onKeyDown={closeOnEscape}
      >
        {value ? formatLongDate(value, locale) : t("dateChoose")}
      </button>
      {month !== null ? (
        // Escape is an extra way out; everything inside is a button of its own.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          id={`${id}-calendar`}
          className={s.calendar}
          onKeyDown={closeOnEscape}
        >
          <MonthGrid
            testId="shoot-day"
            month={month}
            onMonth={setMonth}
            firstMonth={monthOf(today())}
            firstDay={today()}
            picked={value ?? null}
            onDay={(iso) => {
              onChange(iso);
              close();
            }}
          />
        </div>
      ) : null}
    </FieldFrame>
  );
}

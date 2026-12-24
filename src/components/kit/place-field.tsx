"use client";

import { useEffect, useId, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cantonOptions } from "@/lib/canton-names";
import { cantonBeside, type Place } from "@/lib/swiss-places";
import { usePlaceSearch } from "@/lib/use-place-search";
import { FieldFrame, SelectField } from "./field";
import s from "./kit.module.css";

/**
 * Postcode or place. In the panel of a PickWord (the default) the matches
 * stand below the field like its other choices; with `form` it is a field
 * among others and the matches open on top of what follows.
 */
export function PlaceField({
  shown,
  onPick,
  onLeave,
  testId,
  form = false,
  label,
  hint,
  error,
}: {
  /** The place chosen now, if any. */
  shown: string;
  onPick: (place: Place) => void;
  /** Left with something typed that nobody chose from the list. */
  onLeave?: (typed: string) => void;
  testId?: string;
  form?: boolean;
  label?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
}) {
  const t = useTranslations("landing");
  const id = useId();
  const field = useRef<HTMLSpanElement>(null);
  const search = usePlaceSearch({ shown, onPick, onLeave });

  // The panel was opened to type a place.
  useEffect(() => {
    if (!form) field.current?.querySelector("input")?.focus();
  }, [form]);

  // On phones the keyboard takes the lower half of the screen, and with it the
  // matches: the field goes to the top once there are some.
  const open = form && search.matches.length > 0;
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 999px)").matches) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    field.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [open]);

  return (
    <span ref={field} className={s.placeField} data-form={form || undefined}>
      <FieldFrame id={id} label={label ?? t("placePlaceholder")} hint={hint} error={error}>
        <span className={s.placeLine}>
          <input
            id={id}
            className={s.input}
            data-size={form ? undefined : "small"}
            data-testid={testId}
            aria-invalid={error ? true : undefined}
            {...search.inputProps}
            aria-describedby={[search.hintId, error ? `${id}-error` : hint ? `${id}-hint` : ""]
              .filter(Boolean)
              .join(" ")}
          />
          <span id={search.hintId} className="sr-only">
            {t("placeHint")}
          </span>
          <ul aria-label={t("placeResults")} className={s.placeList} {...search.listProps}>
            {search.matches.map((m, i) => (
              <li
                key={`${m.postcode}-${m.name}-${m.canton}`}
                className={s.option}
                {...search.optionProps(i)}
              >
                {m.name}
                <small>
                  {m.postcode} {cantonBeside(m.name, m.canton)}
                </small>
              </li>
            ))}
          </ul>
        </span>
      </FieldFrame>
    </span>
  );
}

/** For a place that is not in the directory: only its canton is asked. */
export function CantonField({
  place,
  value,
  onPick,
  missing,
  testId,
}: {
  place: string;
  value: string;
  onPick: (canton: string) => void;
  /** It was not answered. */
  missing: boolean;
  testId?: string;
}) {
  const t = useTranslations("kit");
  const locale = useLocale();
  return (
    <SelectField
      label={t("placeCanton", { place })}
      value={value}
      error={missing ? t("placeCantonMissing") : undefined}
      data-testid={testId}
      onChange={(e) => onPick(e.target.value)}
    >
      <option value="" disabled>
        {t("placeCantonPick")}
      </option>
      {cantonOptions(locale).map((canton) => (
        <option key={canton.value} value={canton.value}>
          {canton.label}
        </option>
      ))}
    </SelectField>
  );
}

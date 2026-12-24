"use client";

import { useEffect, useId, useRef } from "react";
import { useTranslations } from "next-intl";
import { cantonBeside, type Place } from "@/lib/swiss-places";
import { usePlaceSearch } from "@/lib/use-place-search";
import { FieldFrame } from "./field";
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

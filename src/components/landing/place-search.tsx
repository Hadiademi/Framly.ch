"use client";

import { useTranslations } from "next-intl";
import { cantonBeside, type Place } from "@/lib/swiss-places";
import { usePlaceSearch } from "@/lib/use-place-search";
import s from "./landing.module.css";

/** Postcode or place, with the matches below while typing. */
export function PlaceSearch({
  place,
  labelledBy,
  onPick,
}: {
  place: Place;
  labelledBy: string;
  onPick: (place: Place) => void;
}) {
  const t = useTranslations("landing");
  const search = usePlaceSearch({ shown: place.name, onPick });

  return (
    <div className={s.search}>
      <input
        className={s.placeInput}
        data-testid="landing-place"
        aria-labelledby={labelledBy}
        placeholder={t("placePlaceholder")}
        {...search.inputProps}
      />
      <span id={search.hintId} className="sr-only">
        {t("placeHint")}
      </span>
      <ul aria-label={t("placeResults")} className={s.matches} {...search.listProps}>
        {search.matches.map((m, i) => (
          <li
            key={`${m.postcode}-${m.name}-${m.canton}`}
            className={s.match}
            {...search.optionProps(i)}
          >
            <span className={s.matchCode}>{m.postcode}</span>
            <span className={s.matchName}>{m.name}</span>
            <span className={s.matchCode}>{cantonBeside(m.name, m.canton)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { MapDot, MapTag, MIDDLE, spreadDots, SwissMap } from "@/components/kit/map";
import { Section } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import type { Place } from "@/lib/swiss-places";
import s from "./new-shoots.module.css";

/** One light on the map, its texts already in the page's language. */
export type NewShoot = {
  id: string;
  title: string;
  place: Place | null;
  /** "Thun, 29 km" */
  where: string;
  /** "CHF 800 bis 1’200, 14. Januar 2027" */
  terms: string;
  /** Said only where it is not true for the whole list. */
  isNew: boolean;
};

/**
 * The top of the photographer's start page: the country at night, a light for
 * every shoot worth a look, and next to it their names. The chosen one says
 * what it pays and leads on to the offer.
 */
export function NewShoots({
  shoots,
  from,
  children,
  after,
}: {
  shoots: NewShoot[];
  /** The photographer's own place. */
  from: Place | null;
  /** The heading. */
  children: ReactNode;
  /** Below the list: where the rest is, or what to do when there is no light. */
  after: ReactNode;
}) {
  const t = useTranslations("home.pro");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = shoots.find((x) => x.id === chosenId) ?? shoots.at(0);
  const lights = spreadDots(shoots);
  // Two in one town share a dot; the chosen one gets its own.
  const hidden =
    chosen?.place && !lights.some((x) => x.id === chosen.id) ? chosen.place : null;

  return (
    <Section space="none" className={s.top}>
      <div className={s.words}>{children}</div>
      <SwissMap
        focus={chosen?.place ?? from ?? MIDDLE}
        height={220}
        label={t("map")}
        className={s.map}
      >
        {from ? <MapDot place={from} kind="here" /> : null}
        {lights.map((x) => (
          <MapDot
            key={x.id}
            place={x.place}
            on={x.id === chosen?.id}
            label={x.title}
            onClick={() => setChosenId(x.id)}
          />
        ))}
        {hidden ? <MapDot place={hidden} on /> : null}
        {chosen?.place ? (
          <MapTag place={chosen.place}>{chosen.title}</MapTag>
        ) : from ? (
          <MapTag place={from}>{from.name}</MapTag>
        ) : null}
      </SwissMap>

      <div className={s.list}>
        {shoots.map((x) => (
          <button
            key={x.id}
            type="button"
            className={s.light}
            aria-pressed={x.id === chosen?.id}
            onClick={() => setChosenId(x.id)}
          >
            <i aria-hidden="true" />
            <span className={s.name}>
              {x.title}
              {x.isNew ? <span className="pl-2 text-accent">{t("new")}</span> : null}
            </span>
            <span className={s.where}>{x.where}</span>
          </button>
        ))}
        <div className={s.more}>
          {chosen ? (
            <>
              <p className="text-mute" aria-live="polite">
                {chosen.terms}
              </p>
              <Link href={`/shoots/${chosen.id}`} className={buttonClass("primary", "lg")}>
                {t("offer")}
              </Link>
            </>
          ) : null}
          {after}
        </div>
      </div>
    </Section>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { MapDot, MapTag, MIDDLE, spreadDots, SwissMap } from "@/components/kit/map";
import { Rows } from "@/components/kit/rows";
import { Section } from "@/components/kit/text";
import { NewBadge } from "@/components/new-badge";
import type { Place } from "@/lib/swiss-places";
import s from "./shoots.module.css";

export type ShootLight = { id: string; title: string; place: Place | null };

/** A line of the list, its texts already in the page's language. */
export type ShootLine = {
  id: string;
  title: string;
  /** "Thun, 29 km" */
  where: string;
  /** "14. Januar 2027, 4 Stunden" */
  when: string;
  budget: string;
  isNew: boolean;
  /** The photographer looking at it has already sent an offer. */
  offer: "sent" | "declined" | null;
};

/**
 * The map and the list of open shoots: pointing at a line lights up its dot
 * and names it, and the other way round.
 */
export function OpenShoots({
  lights,
  lines,
  from,
  children,
  below,
}: {
  /** Everything that was found, also what stands on the next page. */
  lights: ShootLight[];
  lines: ShootLine[];
  /** Where the distances are counted from. */
  from: Place | null;
  /** The heading and the filter. */
  children: ReactNode;
  below: ReactNode;
}) {
  const t = useTranslations("browse");
  const [pointed, setPointed] = useState<string | null>(null);
  const light = lights.find((x) => x.id === pointed);
  const shown = spreadDots(lights);
  // Two in one town share a dot; the one pointed at gets its own.
  const hidden = light?.place && !shown.some((x) => x.id === light.id) ? light.place : null;
  const point = (id: string) => ({
    onPointerEnter: () => setPointed(id),
    onPointerLeave: () => setPointed(null),
  });

  return (
    <>
      <Section space="none">
        <div className={s.search}>
          <div className={s.intro}>{children}</div>
          <SwissMap focus={from ?? MIDDLE} label={t("map")}>
            {shown.map((x) => (
              <MapDot
                key={x.id}
                place={x.place}
                on={x.id === pointed}
                href={`/shoots/${x.id}`}
                label={x.title}
                {...point(x.id)}
              />
            ))}
            {hidden ? <MapDot place={hidden} on /> : null}
            {from ? <MapDot place={from} kind="here" /> : null}
            {light?.place ? (
              <MapTag place={light.place}>{light.title}</MapTag>
            ) : from ? (
              <MapTag place={from}>{from.name}</MapTag>
            ) : null}
          </SwissMap>
        </div>
      </Section>

      <Section space="none" className="pt-[18px] lg:pt-9">
        {lines.length > 0 ? (
          <Rows data-testid="browse-list">
            {lines.map((x) => (
              <Link
                key={x.id}
                href={`/shoots/${x.id}`}
                className={s.row}
                onFocus={() => setPointed(x.id)}
                onBlur={() => setPointed(null)}
                {...point(x.id)}
              >
                <h2 className={s.name}>
                  <span>{x.title}</span>
                  {x.offer ? (
                    <span className={`${s.mark} text-mute`} data-testid="shoot-card-bid-sent">
                      {t(x.offer === "declined" ? "notChosen" : "sent")}
                    </span>
                  ) : x.isNew ? (
                    <NewBadge label={t("new")} testId="shoot-card-new" className={s.mark} />
                  ) : null}
                </h2>
                <p>{x.where}</p>
                <p className="text-mute">{x.when}</p>
                <p className={s.budget}>{x.budget}</p>
              </Link>
            ))}
          </Rows>
        ) : null}
        {below}
      </Section>
    </>
  );
}

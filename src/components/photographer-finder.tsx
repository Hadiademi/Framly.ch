"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapDot, MapTag, ReliefCrop, spreadDots, SwissMap } from "@/components/kit/map";
import { Caption, Figure, photoRatio, PhotoWall } from "@/components/kit/photos";
import { Row, Rows } from "@/components/kit/rows";
import { Heading, Section, Verified } from "@/components/kit/text";
import { rateText, ratingText, reliefText, whereText } from "@/components/kit/words";
import { cantonName } from "@/lib/canton-names";
import type { Person, PersonDot } from "@/lib/directory-search";
import type { Place } from "@/lib/swiss-places";
import s from "./photographer-finder.module.css";

/**
 * Photographers on the map and as a wall of their photos. Whoever is pointed
 * at in one is marked in the other.
 */
export function PhotographerFinder({
  children,
  people,
  dots,
  near = null,
  focus,
}: {
  /** What stands beside the map. */
  children: ReactNode;
  /** The ones on this page, in order. */
  people: Person[];
  /** Everyone found. */
  dots: PersonDot[];
  /** The place asked for: marked in red. */
  near?: Pick<Place, "name" | "x" | "y"> | null;
  /** The part of the country a phone shows. */
  focus: Pick<Place, "x" | "y">;
}) {
  const t = useTranslations("directory");
  const [pointed, setPointed] = useState<PersonDot | null>(null);
  const shown = spreadDots(dots);
  // Two in one town share a dot; the one pointed at gets its own.
  const hidden = pointed?.place && !shown.some((d) => d.id === pointed.id) ? pointed : null;

  const point = (person: PersonDot) => ({
    onPointerEnter: () => setPointed(person),
    onPointerLeave: () => setPointed(null),
  });
  const focusOn = (person: PersonDot) => ({
    ...point(person),
    onFocus: () => setPointed(person),
    onBlur: () => setPointed(null),
  });

  const withPhoto = people.filter((p) => p.photo);
  const without = people.filter((p) => !p.photo);

  return (
    <>
      <Section space="none" className={s.head}>
        <div className={s.text}>{children}</div>
        <SwissMap label={t("mapLabel")} focus={focus} height={280} className={s.map}>
          {shown.map((d) => (
            <MapDot
              key={d.id}
              place={d.place}
              on={d.id === pointed?.id}
              label={d.name}
              href={`/photographers/${d.id}`}
              {...point(d)}
            />
          ))}
          {hidden?.place ? <MapDot place={hidden.place} on /> : null}
          {near ? <MapDot place={near} kind="here" /> : null}
          {pointed?.place ? (
            <MapTag place={pointed.place}>{pointed.name}</MapTag>
          ) : near ? (
            <MapTag place={near}>{near.name}</MapTag>
          ) : null}
        </SwissMap>
      </Section>

      {withPhoto.length > 0 ? (
        <Section space="none" className={s.wall}>
          <PhotoWall height={400} few={withPhoto.length < 3}>
            {withPhoto.map((p, i) => (
              <PersonFigure key={p.id} person={p} eager={i < 3} {...focusOn(p)} />
            ))}
          </PhotoWall>
        </Section>
      ) : null}

      {without.length > 0 ? (
        <Section space={withPhoto.length > 0 ? "gap" : "near"}>
          <Heading className="pb-5">{t("withoutPhotos")}</Heading>
          <Rows>
            {without.map((p) => (
              <PersonRow key={p.id} person={p} {...focusOn(p)} />
            ))}
          </Rows>
        </Section>
      ) : null}
    </>
  );
}

function usePersonWords() {
  const t = useTranslations("kit");
  const tReview = useTranslations("review");
  const tDirectory = useTranslations("directory");
  const locale = useLocale();
  return (p: Person) => {
    const town = p.city ?? (p.canton ? cantonName(p.canton, locale) : null);
    const rating =
      p.rating.count > 0
        ? `${ratingText(t, p.rating.avg)}, ${tReview("count", { count: p.rating.count })}`
        : null;
    return {
      where: whereText(t, town, p.km),
      price: rateText(t, p.hourlyRate),
      standing: [p.topPartner ? tDirectory("topPartner") : null, rating].filter(Boolean).join(", "),
      verified: p.verified ? <Verified>{t("verified")}</Verified> : null,
    };
  };
}

type Pointing = Pick<
  React.HTMLAttributes<HTMLElement>,
  "onPointerEnter" | "onPointerLeave" | "onFocus" | "onBlur"
>;

function PersonFigure({
  person,
  eager,
  ...pointing
}: { person: Person; eager: boolean } & Pointing) {
  const t = useTranslations("kit");
  const { where, price, standing, verified } = usePersonWords()(person);
  if (!person.photo) return null;
  const wide = photoRatio(person.photo) > 1;
  return (
    <Figure
      href={`/photographers/${person.id}`}
      photo={person.photo}
      alt={t("photoBy", { name: person.name })}
      sizes={wide ? "(max-width: 999px) 94vw, 50vw" : "(max-width: 999px) 48vw, 28vw"}
      eager={eager}
      data-testid="photographer-card"
      {...pointing}
    >
      <Caption who={person.name} beside={verified} left={where} right={price} />
      {standing ? <span className={s.standing}>{standing}</span> : null}
    </Figure>
  );
}

function PersonRow({ person, ...pointing }: { person: Person } & Pointing) {
  const t = useTranslations("kit");
  const tShoot = useTranslations("shoot");
  const { where, price, standing, verified } = usePersonWords()(person);
  return (
    <Row
      picture={
        <ReliefCrop
          place={person.place}
          label={person.city ? reliefText(t, person.city) : undefined}
        />
      }
      title={person.name}
      href={`/photographers/${person.id}`}
      details={where}
      end={
        verified || price ? (
          <>
            {verified}
            {price ? <p className="text-mute">{price}</p> : null}
          </>
        ) : null
      }
      data-testid="photographer-card"
      {...pointing}
    >
      <p className="text-mute">
        {person.types.map((type) => tShoot(`types.${type}`)).join(", ")}
      </p>
      {standing ? <p className="text-mute">{standing}</p> : null}
    </Row>
  );
}

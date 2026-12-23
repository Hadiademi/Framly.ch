"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { CONTACT_EMAIL } from "@/lib/contact";
import { formatChfAmount } from "@/lib/format";
import { OPENING_TYPE } from "@/lib/landing/picks";
import { atPlace, type Place } from "@/lib/swiss-places";
import { at, mapFocus, spreadDots, Tag, tagSide } from "./map-parts";
import { useWhere, type Near } from "./near";
import { Photo } from "./photo";
import type { LandingPhotographer, LandingShoot, LandingTypePhotos, Side, Viewer } from "./types";
import s from "./landing.module.css";

/** Width of a photo that fills the 3:2 frame in height, in percent of the frame. */
function shareOfFrame(photo: { width: number; height: number }): string {
  return `${Math.min(100, (photo.width / photo.height / 1.5) * 100).toFixed(2)}%`;
}

export function PhotoTypes({ types }: { types: LandingTypePhotos[] }) {
  const t = useTranslations("landing");
  const tShoot = useTranslations("shoot");
  const [chosen, setChosen] = useState<string>(OPENING_TYPE);
  const current = types.find((x) => x.type === chosen) ?? types[0];
  if (!current) return null;
  const label = (type: LandingTypePhotos["type"]) => tShoot(`types.${type}`);

  return (
    <section className={`${s.section} ${s.types}`} aria-labelledby="landing-types">
      <div className={s.typeWords}>
        <h2 id="landing-types">{t("typesTitle")}</h2>
        <div role="group" aria-label={t("typesLabel")}>
          {types.map((x) => (
            <button
              key={x.type}
              type="button"
              aria-pressed={x === current}
              onClick={() => setChosen(x.type)}
            >
              {label(x.type)}
              <span aria-hidden="true">.</span>
            </button>
          ))}
        </div>
      </div>
      <div className={s.typePhotos}>
        <div className={s.typeFrame}>
          {types.map((x) => (
            <div key={x.type} data-on={x === current} aria-hidden={x !== current}>
              {/* Two photos only fit side by side when both are upright. */}
              {(x.photos.every((p) => p.width < p.height) ? x.photos.slice(0, 2) : x.photos.slice(0, 1)).map(
                (p, i) => (
                  <Photo
                    key={p.src}
                    photo={p}
                    alt={i === 0 ? t("typePhotoAlt", { type: label(x.type), name: x.name }) : ""}
                    sizes="(max-width: 999px) 100vw, 66vw"
                    style={{
                      width: shareOfFrame(p),
                      aspectRatio: `${p.width} / ${p.height}`,
                    }}
                  />
                )
              )}
            </div>
          ))}
        </div>
        <p>
          {t.rich(current.city ? "photoByIn" : "photoBy", {
            name: current.name,
            place: current.city ?? "",
            link: (chunks) => <Link href={`/photographers/${current.photographerId}`}>{chunks}</Link>,
          })}
        </p>
      </div>
    </section>
  );
}

const PER_ROW = 3;
const ROWS = 2;
/** Extreme formats would break a row; they are cropped to these. */
const RATIO = { min: 0.6, max: 1.9 };

export function Photographers({
  photographers,
  place,
}: {
  /** Nearest first. */
  photographers: Near<LandingPhotographer>[];
  place: Place;
}) {
  const t = useTranslations("landing");
  const tDir = useTranslations("directory");
  const where = useWhere();
  if (photographers.length === 0) return null;

  const shown = photographers.slice(0, PER_ROW * ROWS).map((p) => ({
    ...p,
    ratio: Math.min(RATIO.max, Math.max(RATIO.min, p.wall.width / p.wall.height)),
  }));
  const rows = Array.from({ length: Math.ceil(shown.length / PER_ROW) }, (_, i) =>
    shown.slice(i * PER_ROW, (i + 1) * PER_ROW)
  );

  return (
    <section id="photographers" className={s.section} aria-labelledby="landing-who">
      <div className={s.whoHead}>
        <h2 id="landing-who">
          {t("whoTitle")}
          <br />
          <span>{t("whoOrder", { place: place.name })}</span>
        </h2>
        <Link href="/photographers">{t("photographersCta")}</Link>
      </div>
      {rows.map((row, i) => {
        // Every photo in a row gets the same height; a row of upright photos
        // stays narrower instead of growing taller than the screen.
        const sum = row.reduce((n, p) => n + p.ratio, 0);
        const width = 94 * Math.min(1, sum / 2.75);
        return (
          <div key={i} className={s.row}>
            {row.map((p) => (
              <Link
                key={p.id}
                href={`/photographers/${p.id}`}
                data-testid="landing-photographer"
                style={
                  {
                    "--ratio": p.ratio,
                    "--share": `${((p.ratio / sum) * width).toFixed(2)}%`,
                  } as React.CSSProperties
                }
              >
                <Photo
                  photo={p.wall}
                  alt={t("workBy", { name: p.name })}
                  sizes="(max-width: 640px) 380px, 45vw"
                />
                <span className={s.personName}>
                  <span>{p.name}</span>
                  {p.verified && (
                    <span className={s.verified}>
                      <svg width="13" height="10" viewBox="0 0 13 10" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                        <path d="M1 5l3.6 3.6L12 1" />
                      </svg>
                      {tDir("verified")}
                    </span>
                  )}
                </span>
                <span className={s.personMore}>
                  <span>{where(p.city, p.km)}</span>
                  {p.hourlyRate !== null && (
                    <span>{t("ratePerHour", { amount: formatChfAmount(p.hourlyRate) })}</span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        );
      })}
    </section>
  );
}

export function HowItGoes({ side, viewer }: { side: Side; viewer: Viewer }) {
  const t = useTranslations("landing");
  return (
    <section className={`${s.section} ${s.how}`} aria-labelledby="landing-how">
      <h2 id="landing-how">{t("howTitle")}</h2>
      <p>{t(side === "client" ? "howClient" : "howPhotographer")}</p>
      <div>
        <p>{t("factReviews")}</p>
        <p>{t("factData")}</p>
        {/* The offer to help is about posting a shoot. */}
        {viewer !== "photographer" && (
          <p data-testid="contact-help">
            {t.rich("factContact", {
              email: CONTACT_EMAIL,
              mail: (chunks) => <a href={`mailto:${CONTACT_EMAIL}`}>{chunks}</a>,
            })}
          </p>
        )}
      </div>
    </section>
  );
}

/** The other half of the marketplace, at night: every open shoot is a light. */
export function NightBand({
  place,
  shoots,
  viewer,
}: {
  place: Place;
  /** Newest first. */
  shoots: LandingShoot[];
  viewer: Viewer;
}) {
  const t = useTranslations("landing");
  const locale = useLocale();
  const dots = spreadDots(shoots);
  const newest = dots[0];
  const spot = newest?.place ?? place;

  return (
    <section className={s.nightBand} aria-labelledby="landing-night">
      <div className={s.nightInner}>
        <h2 id="landing-night">{t("nightTitle")}</h2>
        <div className={s.window}>
          <div className={s.map} style={mapFocus(spot)}>
            <div role="img" aria-label={t("mapNight")} className={s.nightStill} />
            {dots.slice(1).map((x) => (
              <span key={x.id} aria-hidden="true" className={s.shoot} style={at(x.place)} />
            ))}
            <div className={s.marker} data-glow="true" style={at(spot)}>
              <span aria-hidden="true" className={s.markerDot} />
              <Tag side={tagSide(spot)}>
                {newest ? (
                  <Link href={`/shoots/${newest.id}`}>
                    {t(newest.isNew ? "newShootAt" : "openShootAt", {
                      at: atPlace(newest.city, locale),
                    })}
                  </Link>
                ) : (
                  place.name
                )}
              </Tag>
            </div>
          </div>
        </div>
        <div className={s.nightText}>
          <p>{t("nightText")}</p>
          <div>
            {!viewer && (
              <Link
                href={{ pathname: "/register", query: { role: "photographer" } }}
                data-testid="landing-photog-cta"
                className={s.primary}
              >
                {t("photogCta")}
              </Link>
            )}
            <Link href="/pricing">{t("photogPricing")}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

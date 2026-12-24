"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cantonLocative } from "@/lib/canton-names";
import type { CANTONS } from "@/lib/validation/photographer";
import { atPlace, type Place } from "@/lib/swiss-places";
import {
  clockAt,
  FIRST_HOUR,
  LAST_HOUR,
  lightAt,
  printShadow,
  RESTING_HOUR,
} from "@/lib/landing/sun";
import { at, mapFocus, spreadDots, Tag, tagSide } from "./map-parts";
import { PlaceSearch } from "./place-search";
import { Print } from "./print";
import { Relief } from "./relief";
import type { LandingPhotographer, LandingShoot, Side, Viewer } from "./types";
import { useWhere, type Near } from "./near";
import s from "./landing.module.css";

/** The one movement nobody asked for: the sun crosses the map once. */
const SWEEP_MS = 4200;
const SWEEP_FADE_MS = 450;
/** Later than this the visitor is already reading; then the light stays put. */
const SWEEP_LATEST_MS = 12_000;
/** Longer names would push the button over the map. */
const LONGEST_NAME_IN_BUTTON = 15;

export function Stage({
  side,
  onSide,
  place,
  onPlace,
  viewer,
  photographers,
  shoots,
}: {
  side: Side;
  onSide: (side: Side) => void;
  place: Place;
  onPlace: (place: Place) => void;
  viewer: Viewer;
  /** Nearest first. */
  photographers: Near<LandingPhotographer>[];
  /** Nearest first. */
  shoots: Near<LandingShoot>[];
}) {
  const t = useTranslations("landing");
  const where = useWhere();
  const questionId = useId();
  const section = useRef<HTMLElement>(null);
  const [hour, setHour] = useState(RESTING_HOUR);
  const [sliding, setSliding] = useState(false);
  // An hour the visitor set goes along to the order form; the sweep's does not.
  const [hourChosen, setHourChosen] = useState(false);
  // Once the visitor does anything on the stage, the sweep does not start.
  const touched = useRef(false);
  /** The running animation frame; 0 when the sun stands still. */
  const sweep = useRef(0);

  function stopSweep() {
    cancelAnimationFrame(sweep.current);
    sweep.current = 0;
  }

  function changeSide(next: Side) {
    // Nobody chose the hour the sweep happens to be at.
    if (sweep.current) setHour(RESTING_HOUR);
    stopSweep();
    onSide(next);
  }

  function startSweep(): boolean {
    const top = section.current?.getBoundingClientRect().top ?? -Infinity;
    if (
      touched.current ||
      side !== "client" ||
      document.hidden ||
      performance.now() > SWEEP_LATEST_MS ||
      top < -120 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return false;
    }
    touched.current = true;
    const start = performance.now() + SWEEP_FADE_MS;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / SWEEP_MS));
      setHour(FIRST_HOUR + (RESTING_HOUR - FIRST_HOUR) * (1 - Math.pow(1 - p, 2.4)));
      sweep.current = p < 1 ? requestAnimationFrame(step) : 0;
    };
    setHour(FIRST_HOUR);
    sweep.current = requestAnimationFrame(step);
    return true;
  }
  useEffect(() => () => cancelAnimationFrame(sweep.current), []);

  const nearest = photographers[0];
  const [shootId, setShootId] = useState<string | null>(null);
  const nearby = shoots.slice(0, 3);
  const shoot = nearby.find((x) => x.id === shootId) ?? nearby[0];

  const client = side === "client";
  const clock = clockAt(hour);
  const light = t(`light.${lightAt(hour)}`);

  return (
    // Only watches for the first touch or key, to leave the light alone then.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      ref={section}
      className={s.stage}
      data-side={side}
      aria-labelledby={questionId}
      onPointerDown={() => (touched.current = true)}
      onKeyDown={() => (touched.current = true)}
    >
      <div className={s.switch} role="group" aria-label={t("sideLabel")}>
        {(["client", "photographer"] as const).map((x) => (
          <button
            key={x}
            type="button"
            data-testid={`landing-side-${x}`}
            aria-pressed={x === side}
            onClick={() => changeSide(x)}
          >
            {t(x === "client" ? "sideClient" : "sidePhotographer")}
          </button>
        ))}
      </div>

      <div className={s.window}>
        <div className={s.map} style={mapFocus(place)}>
          <Relief
            hour={hour}
            night={!client}
            label={t(client ? "mapDay" : "mapNight")}
            wanted={sliding}
            onReady={startSweep}
          />
          {client
            ? spreadDots(photographers).map((p) => (
                <span key={p.id} aria-hidden="true" className={s.person} style={at(p.place)} />
              ))
            : // The chosen one last, so its glow lies on top.
              spreadDots(shoot ? [shoot, ...shoots] : [])
                .reverse()
                .map((x) => (
                  <span
                    key={x.id}
                    aria-hidden="true"
                    className={s.shoot}
                    data-on={x.id === shoot?.id}
                    style={at(x.place)}
                  />
                ))}
          <div className={s.marker} style={at(place)}>
            <span aria-hidden="true" className={s.markerDot} />
            <Tag side={tagSide(place)}>{place.name}</Tag>
          </div>
        </div>

        {client && nearest && (
          <Print
            person={nearest}
            where={where(nearest.city, nearest.km)}
            shadow={printShadow(hour)}
          />
        )}
        {!client && shoot && (
          <div className={s.card}>
            <span className={s.cardKind}>{shoot.kind}</span>
            <span>{where(shoot.city, shoot.km)}</span>
            <span>{shoot.when}</span>
            <span className={s.cardBudget}>{shoot.budget}</span>
            <Link href={`/shoots/${shoot.id}`} className={s.cardButton}>
              {t("makeOffer")}
            </Link>
          </div>
        )}
      </div>

      <div className={s.question}>
        <h1 id={questionId}>{t(client ? "clientQuestion" : "photographerQuestion")}</h1>
        <PlaceSearch place={place} labelledBy={questionId} onPick={onPlace} />
      </div>

      <div className={s.start}>
        <p data-testid={client ? "landing-free-note" : undefined}>
          {t(client ? "clientPitch" : "photographerPitch")}
        </p>
        <div>
          {client ? (
            <ClientButtons
              place={place}
              time={hourChosen ? clock : null}
              viewer={viewer}
              hasPeople={photographers.length > 0}
            />
          ) : (
            <PhotographerButtons place={place} viewer={viewer} shoots={shoots} />
          )}
        </div>
      </div>

      {client ? (
        <div className={s.time}>
          <div className={s.clock}>
            <span>{clock}</span>
            <span>{light}</span>
          </div>
          <input
            type="range"
            className={s.slider}
            data-testid="landing-hour"
            min={FIRST_HOUR}
            max={LAST_HOUR}
            step={0.25}
            value={hour}
            aria-label={t("hourLabel")}
            aria-valuetext={t("hourValue", { time: clock, light })}
            onFocus={() => setSliding(true)}
            onPointerDown={() => {
              stopSweep();
              setSliding(true);
            }}
            onChange={(e) => {
              stopSweep();
              setSliding(true);
              setHour(Number(e.target.value));
              setHourChosen(true);
            }}
          />
          <p className={s.legend}>{t("clientLegend")}</p>
        </div>
      ) : (
        <div className={s.time}>
          <h2>{t(shoot ? "shootsNearby" : "noShootsTitle")}</h2>
          {nearby.map((x) => {
            const on = x.id === shoot?.id;
            return (
              <div key={x.id} className={s.job}>
                <button type="button" aria-pressed={on} onClick={() => setShootId(x.id)}>
                  <span aria-hidden="true" />
                  <span>{x.kind}</span>
                  <span>{where(x.city, x.km)}</span>
                </button>
                {on && (
                  <div className={s.jobMore}>
                    <span>{x.when}</span>
                    <span>{x.budget}</span>
                    <Link href={`/shoots/${x.id}`}>{t("makeOffer")}</Link>
                  </div>
                )}
              </div>
            );
          })}
          {!shoot && <p className={s.noShoots}>{t("noShootsText")}</p>}
          <p className={s.legend}>
            {t("photographerLegend")}
          </p>
        </div>
      )}
    </section>
  );
}

function ClientButtons({
  place,
  time,
  viewer,
  hasPeople,
}: {
  place: Place;
  /** "17:30", if the visitor chose one. */
  time: string | null;
  viewer: Viewer;
  hasPeople: boolean;
}) {
  const t = useTranslations("landing");
  const locale = useLocale();
  return (
    <>
      {/* Photographers cannot post shoots. */}
      {viewer !== "photographer" && (
        <Link
          href={{
            pathname: "/shoots/new",
            // Read by lib/shoot-form-start.ts.
            query: {
              ort: place.name,
              kanton: place.canton,
              ...(place.severalPostcodes ? null : { plz: place.postcode }),
              ...(time ? { zeit: time } : null),
            },
          }}
          className={s.primary}
          data-testid="landing-post"
        >
          {place.name.length > LONGEST_NAME_IN_BUTTON
            ? t("cta")
            : t("postAt", { at: atPlace(place.name, locale) })}
        </Link>
      )}
      {hasPeople ? (
        <a href="#photographers" className={s.secondary}>
          {t("seePhotographers")}
        </a>
      ) : (
        <Link href="/photographers" className={s.secondary}>
          {t("seePhotographers")}
        </Link>
      )}
    </>
  );
}

function PhotographerButtons({
  place,
  viewer,
  shoots,
}: {
  place: Place;
  viewer: Viewer;
  shoots: Near<LandingShoot>[];
}) {
  const t = useTranslations("landing");
  const locale = useLocale();
  // A canton without open shoots would open an empty list.
  const here = shoots.some((x) => x.place?.canton === place.canton);
  const shootsLink = (
    <Link
      href={here ? { pathname: "/shoots", query: { canton: place.canton } } : "/shoots"}
      className={shoots.length > 0 ? s.primary : s.secondary}
    >
      {here
        ? t("shootsIn", {
            canton: cantonLocative(place.canton as (typeof CANTONS)[number], locale),
          })
        : t("allShoots")}
    </Link>
  );
  const join = !viewer && (
    <Link
      href={{ pathname: "/register", query: { role: "photographer" } }}
      className={shoots.length > 0 ? s.secondary : s.primary}
    >
      {t("photogCta")}
    </Link>
  );
  return shoots.length > 0 ? (
    <>
      {shootsLink}
      {join}
    </>
  ) : (
    <>
      {join}
      {shootsLink}
    </>
  );
}

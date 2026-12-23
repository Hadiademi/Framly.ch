"use client";

import { useMemo, useState } from "react";
import type { Place } from "@/lib/swiss-places";
import { LandingFooter } from "./footer";
import { LandingHeader } from "./header";
import { nearestFirst } from "./near";
import { HowItGoes, NightBand, Photographers, PhotoTypes } from "./sections";
import { Stage } from "./stage";
import type { LandingPhotographer, LandingShoot, LandingTypePhotos, Side, Viewer } from "./types";
import s from "./landing.module.css";

/**
 * The home page: a relief of Switzerland where a visitor says where the shoot
 * is (by day, clients) or looks for one (by night, photographers). Side and
 * place are shared by the whole page, so everything below follows them.
 */
export function Landing({
  viewer,
  startPlace,
  photographers,
  types,
  shoots,
}: {
  viewer: Viewer;
  startPlace: Place;
  /** Best ranked first. */
  photographers: LandingPhotographer[];
  types: LandingTypePhotos[];
  /** Newest first. */
  shoots: LandingShoot[];
}) {
  const [side, setSide] = useState<Side>(viewer === "photographer" ? "photographer" : "client");
  const [place, setPlace] = useState(startPlace);
  const people = useMemo(() => nearestFirst(photographers, place), [photographers, place]);
  const jobs = useMemo(() => nearestFirst(shoots, place), [shoots, place]);

  return (
    <div className={s.page}>
      <LandingHeader side={side} viewer={viewer} />
      <main id="main">
        <div className={s.room} data-side={side}>
          <Stage
            side={side}
            onSide={setSide}
            place={place}
            onPlace={setPlace}
            viewer={viewer}
            photographers={people}
            shoots={jobs}
          />
        </div>
        {side === "client" && (
          <>
            <PhotoTypes types={types} />
            <Photographers photographers={people} place={place} />
          </>
        )}
        <HowItGoes side={side} viewer={viewer} />
        {side === "client" && <NightBand place={place} shoots={shoots} viewer={viewer} />}
      </main>
      <LandingFooter signedIn={viewer !== null} />
    </div>
  );
}

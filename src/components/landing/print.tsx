"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Photo } from "./photo";
import type { LandingPhotographer } from "./types";
import s from "./landing.module.css";

/** The nearest photographer as a small photo print, lit like the map. */
export function Print({
  person,
  where,
  shadow,
}: {
  person: LandingPhotographer;
  where: string | null;
  shadow: string;
}) {
  const t = useTranslations("landing");
  // The photo before stays underneath while the new one fades in.
  const [stack, setStack] = useState([person]);
  if (stack[stack.length - 1].id !== person.id) {
    setStack([stack[stack.length - 1], person]);
  }

  return (
    <Link href={`/photographers/${person.id}`} className={s.print} data-testid="landing-print">
      <span className={s.printFrame} style={{ boxShadow: shadow }}>
        <span className={s.printPhoto}>
          {stack.map((p, i) => (
            <Photo
              key={p.id}
              photo={p.print}
              alt={p.id === person.id ? t("workBy", { name: p.name }) : ""}
              sizes="250px"
              eager
              className={i > 0 ? s.fadeIn : undefined}
              style={{ objectPosition: p.print.focus ?? undefined }}
            />
          ))}
        </span>
        <span className={s.printText}>
          <span className={s.printName}>{person.name}</span>
          {where}
        </span>
      </span>
    </Link>
  );
}

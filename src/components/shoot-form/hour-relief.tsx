"use client";

import { useEffect, useRef, useState } from "react";
import { ReliefPlayer } from "@/components/landing/relief-player";
import { RESTING_HOUR } from "@/lib/landing/sun";
import { useTheme, type Theme } from "@/lib/use-theme";
import s from "./shoot-form.module.css";

/**
 * The relief in the light of an hour, for a SwissMap. Without an hour it is
 * the still picture; the other 30 (2-4 MB) load once somebody sets one.
 */
export function HourRelief({ hour }: { hour: number | null }) {
  const theme = useTheme();
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ReliefPlayer | null>(null);
  const [drawn, setDrawn] = useState<Theme | null>(null);
  const wanted = hour !== null;

  useEffect(() => {
    if (!wanted || !canvas.current) return;
    const current = new ReliefPlayer(canvas.current, theme, () => setDrawn(theme));
    player.current = current;
    void current.load().then(() => {
      current.draw();
      void current.refine();
    });
    return () => current.stop();
  }, [theme, wanted]);

  useEffect(() => {
    player.current?.show(hour ?? RESTING_HOUR);
  }, [hour, theme]);

  return (
    <>
      <div className={s.still} />
      <canvas ref={canvas} className={s.hours} data-live={wanted && drawn === theme} />
    </>
  );
}

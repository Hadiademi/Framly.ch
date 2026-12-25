"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTheme, type Theme } from "@/lib/use-theme";
import { ReliefPlayer } from "./relief-player";
import s from "./landing.module.css";

type Connection = { saveData?: boolean; effectiveType?: string };

/** The 1-2 MB of pictures only come by themselves where that costs nobody much. */
function mayPreload(): boolean {
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  return !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? "");
}

/**
 * Switzerland as a plaster relief, in the light of `hour` or at night. The
 * page starts with one still picture (CSS background); the other hours load
 * after the page itself, or at once when `wanted` (someone uses the slider).
 */
export function Relief({
  hour,
  night,
  label,
  wanted,
  onReady,
}: {
  hour: number;
  night: boolean;
  label: string;
  wanted: boolean;
  /** Runs once every hour can be shown; returns whether it changed the hour. */
  onReady: () => boolean;
}) {
  const theme = useTheme();
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ReliefPlayer | null>(null);
  // The canvas covers the still once it shows this theme's pictures.
  const [drawn, setDrawn] = useState<Theme | null>(null);
  const ready = useEffectEvent(onReady);

  useEffect(() => {
    if (!canvas.current) return;
    const current = new ReliefPlayer(canvas.current, theme, () => setDrawn(theme));
    player.current = current;
    return () => current.stop();
  }, [theme]);

  useEffect(() => {
    player.current?.show(hour);
  }, [hour, theme]);

  useEffect(() => {
    const current = player.current;
    if (!current || (!wanted && !mayPreload())) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const start = () =>
      void current.load().then((complete) => {
        if (cancelled) return;
        const moved = complete && ready();
        if (!moved) current.draw();
        if (wanted) void current.refine();
      });
    // Not before the page's own load event, so the pictures never compete with it.
    const later = () => {
      timer = setTimeout(start, 200);
    };
    if (wanted) start();
    else if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener("load", later);
    };
  }, [theme, wanted]);

  return (
    <div role="img" aria-label={label} className={s.relief}>
      <div className={s.day} />
      <canvas ref={canvas} className={s.canvas} data-live={drawn === theme} />
      <div className={s.night} data-on={night} />
    </div>
  );
}

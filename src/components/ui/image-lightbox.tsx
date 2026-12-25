"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { linkClass } from "@/components/kit/text";
import { photoSource } from "@/lib/photo-source";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import { isPublicImage } from "@/lib/public-image";

const PICTURE =
  "object-contain p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:p-6";

/** A finger that moves less than this sideways was a tap. */
const SWIPE = 40;

/**
 * A photo as large as the screen. The native <dialog> keeps the focus inside,
 * closes on Escape and gives the focus back to the photo that opened it. A
 * tap on the photo goes on to the next one, or closes when there is only one.
 */
export function ImageLightbox({
  photo,
  nextSrc,
  alt,
  caption,
  steps,
  onClose,
}: {
  /** An address, or a stored photo, whose preview stands there until it has loaded. */
  photo: string | StoredPhoto;
  /** The photo one tap further: fetched ahead, so that the tap shows it at once. */
  nextSrc?: string;
  alt?: string;
  caption?: string | null;
  /** One of several photos: `at` counts from 0. Arrow keys and swiping work too. */
  steps?: { at: number; of: number; go: (by: 1 | -1) => void };
  onClose: () => void;
}) {
  const src = typeof photo === "string" ? photo : photo.src;
  const t = useTranslations("kit");
  const tCommon = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  const touchedAt = useRef<number | null>(null);
  const close = () => ref.current?.close();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={alt || caption || t("show")}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") steps?.go(1);
        if (e.key === "ArrowLeft") steps?.go(-1);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col bg-[#0a0a0a] p-0 text-white open:flex"
    >
      <div className="relative min-h-0 flex-1">
        {/* As large as the screen needs it; a private photo is the stored file. */}
        <Image
          key={src}
          {...(typeof photo === "string" ? { src } : photoSource(photo))}
          alt={alt ?? ""}
          fill
          sizes="100vw"
          loading="eager"
          unoptimized={!isPublicImage(src)}
          className={PICTURE}
          style={{ objectFit: "contain", backgroundOrigin: "content-box" }}
        />
        {nextSrc && nextSrc !== src && isPublicImage(nextSrc) ? (
          <Image
            key={`next ${nextSrc}`}
            src={nextSrc}
            alt=""
            fill
            sizes="100vw"
            loading="eager"
            fetchPriority="low"
            aria-hidden="true"
            className={`${PICTURE} invisible`}
          />
        ) : null}
        <button
          type="button"
          aria-label={steps ? t("nextPhoto") : tCommon("close")}
          className={`absolute inset-0 h-full w-full touch-pinch-zoom focus-visible:outline-offset-[-6px]! ${steps ? "" : "cursor-zoom-out"}`}
          onClick={() => (steps ? steps.go(1) : close())}
          onTouchStart={(e) => {
            touchedAt.current = e.touches.length === 1 ? e.touches[0].clientX : null;
          }}
          onTouchEnd={(e) => {
            if (!steps || touchedAt.current === null) return;
            const moved = e.changedTouches[0].clientX - touchedAt.current;
            if (Math.abs(moved) > SWIPE) steps.go(moved < 0 ? 1 : -1);
          }}
        />
      </div>
      <div className="flex items-baseline gap-5 px-6 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-[17px]">
        {caption ? <p className="min-w-0 font-medium">{caption}</p> : null}
        {steps ? (
          <p className="shrink-0" aria-live="polite">
            {t("photoOf", { at: steps.at + 1, of: steps.of })}
          </p>
        ) : null}
        <button type="button" className={`${linkClass} ml-auto shrink-0`} onClick={close}>
          {tCommon("close")}
        </button>
      </div>
    </dialog>
  );
}

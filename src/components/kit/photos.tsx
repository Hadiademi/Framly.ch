import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Photo } from "@/components/landing/photo";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import s from "./kit.module.css";

/** Very wide or very tall photos are cropped to this, or they break the wall. */
const WIDEST = 2.4;
const TALLEST = 0.56;

export function photoRatio({ width, height }: Pick<StoredPhoto, "width" | "height">): number {
  return Math.min(WIDEST, Math.max(TALLEST, width / height));
}

/**
 * Photos in their own shape, side by side in lines of equal height.
 * `height`/`heightSmall` (phones) are what a line aims for, in px.
 */
export function PhotoWall({
  children,
  height = 330,
  heightSmall = 208,
  few = false,
  ...rest
}: {
  children: ReactNode;
  height?: number;
  heightSmall?: number;
  /** One or two photos: shown at the aimed height instead of filling the line. */
  few?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={s.wall}
      data-few={few || undefined}
      style={
        { "--height": `${height}px`, "--height-small": `${heightSmall}px` } as React.CSSProperties
      }
      {...rest}
    >
      {children}
    </div>
  );
}

/** Up to three photos in one line; on phones the line scrolls sideways. */
export function PhotoStrip({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={s.strip} {...rest}>
      {children}
    </div>
  );
}

type FigureProps = {
  photo: StoredPhoto;
  alt: string;
  sizes: string;
  eager?: boolean;
  /** Below the photo: name, verified, place, price … */
  children?: ReactNode;
  className?: string;
};

/** Class and custom property of one photo in a wall, for `<a>`/`<button>` of your own. */
export function figureProps(photo: StoredPhoto): {
  className: string;
  style: React.CSSProperties;
} {
  return {
    className: s.figure,
    style: { "--ratio": photoRatio(photo).toFixed(3) } as React.CSSProperties,
  };
}

export function FigurePhoto({
  photo,
  alt,
  sizes,
  eager,
}: Pick<FigureProps, "photo" | "alt" | "sizes" | "eager">) {
  return (
    <span className={s.figurePhoto}>
      <Photo photo={photo} alt={alt} sizes={sizes} eager={eager} />
    </span>
  );
}

/** A photo in a wall or strip; a link when `href` is given. */
export function Figure({
  href,
  photo,
  alt,
  sizes,
  eager,
  children,
  className = "",
  ...rest
}: FigureProps & { href?: string } & Omit<
    React.HTMLAttributes<HTMLElement>,
    "children" | "className"
  >) {
  const own = figureProps(photo);
  const content = (
    <>
      <FigurePhoto photo={photo} alt={alt} sizes={sizes} eager={eager} />
      {children}
    </>
  );
  const props = { ...own, className: `${own.className} ${className}`, ...rest };
  return href ? (
    <Link href={href} {...props}>
      {content}
    </Link>
  ) : (
    <div {...props}>{content}</div>
  );
}

/** Two quiet lines under a photo: who, then where and for how much. */
export function Caption({
  who,
  beside,
  left,
  right,
}: {
  who: ReactNode;
  beside?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <>
      <span className={s.caption}>
        <span className={s.who}>{who}</span>
        {beside}
      </span>
      {left || right ? (
        <span className={s.captionMore}>
          <span>{left}</span>
          <span>{right}</span>
        </span>
      ) : null}
    </>
  );
}

export const priceClass = s.price;
export const whoClass = s.who;

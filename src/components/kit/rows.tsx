import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import s from "./kit.module.css";

/** A list of rows between hairlines. */
export function Rows({
  children,
  ...rest
}: { children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={s.rows} {...rest}>
      {children}
    </div>
  );
}

/**
 * Picture (a photo or a map close-up), title, a line of details, and at the
 * end what can be done. With `href` the whole row leads there.
 */
export function Row({
  picture,
  title,
  href,
  details,
  end,
  children,
  ...rest
}: {
  picture?: ReactNode;
  title: ReactNode;
  href?: string;
  details?: ReactNode;
  end?: ReactNode;
  /** More under the details, inside the same column. */
  children?: ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  return (
    <article className={s.row} data-picture={picture ? undefined : "false"} {...rest}>
      {picture ? <div className={s.rowPicture}>{picture}</div> : null}
      <div className="min-w-0">
        <h3 className={s.rowTitle}>
          {href ? (
            <Link href={href} className={s.rowLink}>
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
        {details ? <p className="text-mute">{details}</p> : null}
        {children}
      </div>
      {end ? <div className={s.rowEnd}>{end}</div> : null}
    </article>
  );
}

/** Name and value pairs, as a real description list. */
export function Facts({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <dl className={`${s.facts} ${className}`}>{children}</dl>;
}

export function Fact({
  label,
  children,
  end,
  ...rest
}: {
  label: ReactNode;
  children: ReactNode;
  /** A link or switch at the end of the line. */
  end?: ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest}>
      <dt>{label}</dt>
      <dd className={end ? undefined : "lg:col-span-2"}>{children}</dd>
      {end ? <dd className={s.factEnd}>{end}</dd> : null}
    </div>
  );
}

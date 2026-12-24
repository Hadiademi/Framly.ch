import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import s from "./kit.module.css";

type Space = "none" | "top" | "near" | "gap";

/** Text link: underlined, 44px high. For a `<button>`, use the class. */
export const linkClass = s.link;
export const actionsClass = s.actions;
export const leadClass = s.lead;
export const amountClass = s.amount;

/**
 * One band of the page between the two gutters. `space` is the air above it:
 * `top` under the header, `gap` before a new topic, `near` before one that
 * belongs to what stands above.
 */
export function Section({
  space = "gap",
  className = "",
  children,
  ...rest
}: {
  space?: Space;
  className?: string;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "className">) {
  return (
    <section
      className={`${s.section} ${space === "none" ? "" : s[space]} ${className}`}
      {...rest}
    >
      {children}
    </section>
  );
}

/**
 * The page's heading; `second` is its quiet second line. `ref` with
 * `tabIndex={-1}` lets a page with steps move the focus here.
 */
export function Title({
  children,
  second,
  ...heading
}: {
  children: ReactNode;
  second?: ReactNode;
} & Pick<React.ComponentProps<"h1">, "id" | "ref" | "tabIndex">) {
  return (
    <h1 className={s.title} {...heading}>
      {children}
      {second ? <SecondLine>{second}</SecondLine> : null}
    </h1>
  );
}

export function Heading({
  children,
  second,
  id,
  as: Tag = "h2",
  className = "",
}: {
  children: ReactNode;
  second?: ReactNode;
  id?: string;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <Tag className={`${s.heading} ${className}`} id={id}>
      {children}
      {second ? <SecondLine>{second}</SecondLine> : null}
    </Tag>
  );
}

function SecondLine({ children }: { children: ReactNode }) {
  return (
    <>
      {/* A space for screen readers and copied text; the span is a block. */}{" "}
      <span className={s.second}>{children}</span>
    </>
  );
}

/** A heading with something at the other end of its line. */
export function HeadRow({
  children,
  align = "baseline",
}: {
  children: ReactNode;
  align?: "baseline" | "end";
}) {
  return (
    <div className={s.headRow} data-align={align}>
      {children}
    </div>
  );
}

export function TextLink({
  className = "",
  ...props
}: React.ComponentProps<typeof Link>) {
  return <Link className={`${s.link} ${className}`} {...props} />;
}

/** "✓ Verifiziert" beside a name. */
export function Verified({ children }: { children: ReactNode }) {
  return <span className={s.verified}>✓ {children}</span>;
}

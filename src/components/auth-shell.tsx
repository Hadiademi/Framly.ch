import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { MapDot, MIDDLE, SwissMap } from "@/components/kit/map";
import { Link } from "@/i18n/navigation";
import type { AuthMapDot } from "@/lib/auth-map";
import shell from "./shell.module.css";
import s from "./auth-shell.module.css";

/**
 * Frame of the pages people get in through (sign in, register, password):
 * the map on one side, the form on the other.
 */
export function AuthShell({
  dots = [],
  night = false,
  label,
  children,
}: {
  dots?: readonly AuthMapDot[];
  /** Photographers find Switzerland by night, as everywhere on the site. */
  night?: boolean;
  /** What the map shows, for people who cannot see it. */
  label?: string;
  children: ReactNode;
}) {
  const t = useTranslations("auth");
  const tLanding = useTranslations("landing");
  return (
    <main className={s.shell}>
      <div className={s.side} data-night={night || undefined}>
        <Link href="/" aria-label={tLanding("home")} className={`${shell.brand} ${s.brand}`}>
          Framly<span>.</span>
        </Link>
        <SwissMap
          className={s.map}
          focus={MIDDLE}
          height={290}
          label={label ?? t("map")}
          picture={
            <>
              <div className={s.day} />
              <div className={s.night} data-night data-on={night} />
            </>
          }
        >
          {dots.map((dot) => (
            <MapDot key={`${dot.x} ${dot.y}`} place={dot} />
          ))}
        </SwissMap>
      </div>
      <div className={s.form}>{children}</div>
    </main>
  );
}

/** What happened before: the account exists, the link was too old. */
export function AuthNotice({
  tone = "info",
  testId,
  children,
}: {
  tone?: "info" | "error";
  testId?: string;
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      data-testid={testId}
      className={`border-y border-line py-3 ${tone === "error" ? "text-accent" : ""}`}
    >
      {children}
    </p>
  );
}

"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { postShootHref } from "@/lib/post-shoot-href";
import { LocaleLinks } from "./locale-links";
import type { Side, Viewer } from "./types";
import s from "./landing.module.css";

const LINKS = [
  { href: "/photographers", label: "photographers" },
  { href: "/shoots", label: "browseShoots" },
  { href: "/pricing", label: "pricing" },
] as const;

export function LandingHeader({ side, viewer }: { side: Side; viewer: Viewer }) {
  const t = useTranslations("landing");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();

  const account = viewer
    ? { href: "/home", label: tNav("home") }
    : { href: "/login", label: tNav("login") };
  // Photographers cannot post; their own work is the shortcut for them.
  const action =
    viewer === "photographer"
      ? { href: "/my-bids", label: tNav("myBids") }
      : { href: postShootHref(viewer), label: tNav("createShoot") };
  const brand = (
    <Link href="/" aria-label={t("home")} className={s.brand} onClick={close}>
      Framly<span>.</span>
    </Link>
  );

  return (
    <header className={s.room} data-side={side}>
      <div className={s.header}>
        {brand}
        <nav className={s.wideOnly} aria-label={t("mainNav")}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href}>
              {tNav(l.label)}
            </Link>
          ))}
        </nav>
        <div className={`${s.wideOnly} ${s.headerEnd}`}>
          <LocaleSwitcher persist={viewer !== null} plain />
          <Link href={account.href}>{account.label}</Link>
          <Link href={action.href} className={s.headerAction}>
            {action.label}
          </Link>
        </div>
        <div className={`${s.narrowOnly} ${s.headerEnd}`}>
          <Link href={account.href}>{account.label}</Link>
          <button
            type="button"
            aria-haspopup="dialog"
            data-testid="landing-menu-open"
            onClick={() => menu.current?.showModal()}
          >
            {t("menu")}
          </button>
        </div>
      </div>

      <dialog ref={menu} className={s.menu} aria-label={t("menu")} data-testid="landing-menu">
        <div className={s.menuInner}>
          <div className={s.menuTop}>
            {brand}
            <button type="button" onClick={close}>
              {tCommon("close")}
            </button>
          </div>
          <nav aria-label={t("mainNav")}>
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} onClick={close}>
                {tNav(l.label)}
              </Link>
            ))}
            <Link href={account.href} onClick={close}>
              {account.label}
            </Link>
          </nav>
          <div>
            <LocaleLinks persist={viewer !== null} className={s.menuLocales} />
            <Link href={action.href} className={s.primary} onClick={close}>
              {action.label}
            </Link>
          </div>
        </div>
      </dialog>
    </header>
  );
}

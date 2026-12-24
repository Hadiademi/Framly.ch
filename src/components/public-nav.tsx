"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { LocaleLinks } from "@/components/landing/locale-links";
import { buttonClass } from "@/components/ui/button";
import s from "./shell.module.css";

const LINKS = [
  { href: "/photographers", label: "photographers" },
  { href: "/shoots", label: "browseShoots" },
  { href: "/pricing", label: "pricing" },
] as const;

/**
 * Header for visitors outside the landing page (directory, profiles, shoots,
 * prices, legal pages): the same words as there. Signed-in people get AppNav.
 */
export function PublicNav() {
  const t = useTranslations("nav");
  const tLanding = useTranslations("landing");
  const tCommon = useTranslations("common");
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();

  const brand = (
    <Link href="/" aria-label={tLanding("home")} className={s.brand} onClick={close}>
      Framly<span>.</span>
    </Link>
  );
  // Writing a new shoot is not reading the open ones.
  const isOpen = (href: string) =>
    pathname !== "/shoots/new" && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className={`app-head ${s.head}`}>
      <div className={s.bar}>
        {brand}
        <nav aria-label={t("main")} className={s.links}>
          {LINKS.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={isOpen(href) ? "page" : undefined}>
              {t(label)}
              {isOpen(href) ? (
                <span aria-hidden="true" className={s.period}>
                  .
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className={s.end}>
          <ThemeToggle />
          <Link href="/login" className="whitespace-nowrap hover:underline">
            {t("login")}
          </Link>
          <Link href="/shoots/new" className={s.action}>
            {t("createShoot")}
          </Link>
          <button
            type="button"
            aria-haspopup="dialog"
            data-testid="public-menu-open"
            className="h-11 font-medium lg:hidden"
            onClick={() => menu.current?.showModal()}
          >
            {tLanding("menu")}
          </button>
        </div>
      </div>

      <dialog
        ref={menu}
        aria-label={tLanding("menu")}
        data-testid="public-menu"
        className="m-0 h-dvh max-h-none w-full max-w-none overscroll-contain bg-paper text-ink"
      >
        <div className="flex min-h-full flex-col">
          <div className={`${s.bar} w-full justify-between`}>
            {brand}
            <button type="button" className="font-medium" onClick={close}>
              {tCommon("close")}
            </button>
          </div>
          <nav
            aria-label={t("main")}
            className="flex flex-1 flex-col items-start px-(--gutter) pb-6 pt-10 text-[46px] font-medium leading-[64px] tracking-[-0.03em]"
          >
            {LINKS.map(({ href, label }) => (
              <Link key={href} href={href} onClick={close}>
                {t(label)}
              </Link>
            ))}
            <Link href="/login" onClick={close}>
              {t("login")}
            </Link>
            <Link href="/register" onClick={close}>
              {t("register")}
            </Link>
          </nav>
          <div className="px-(--gutter) pb-[max(34px,env(safe-area-inset-bottom))]">
            <LocaleLinks persist={false} className={`${s.locales} pb-4 leading-[44px] text-mute`} />
            <Link href="/shoots/new" className={buttonClass("primary", "lg")} onClick={close}>
              {t("createShoot")}
            </Link>
          </div>
        </div>
      </dialog>
    </header>
  );
}

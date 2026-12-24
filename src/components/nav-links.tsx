"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import s from "./shell.module.css";

type Role = "client" | "photographer";

const LINKS = {
  client: ["home", "photographers", "myShoots", "messages"],
  photographer: ["home", "browseShoots", "myBids", "messages", "subscription"],
} as const;

const HREF = {
  home: "/home",
  photographers: "/photographers",
  myShoots: "/my-shoots",
  browseShoots: "/shoots",
  myBids: "/my-bids",
  messages: "/messages",
  subscription: "/pricing",
} as const;

/** A shoot's own page belongs to "my shoots" for the client who posted it. */
function isActive(pathname: string, href: string, role: Role): boolean {
  if (pathname === "/shoots/new") return false;
  if (role === "client" && href === "/my-shoots" && pathname.startsWith("/shoots/")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The main navigation: words only, a red period behind the open page. Once in
 * the header (`wide`) and once at the bottom of a phone, where the words are
 * shorter and every page has to be within reach.
 */
export function NavLinks({
  role,
  messagesUnread,
  variant,
  isAdmin = false,
}: {
  role: Role;
  messagesUnread: number;
  variant: "header" | "tabs";
  isAdmin?: boolean;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const tabs = variant === "tabs";

  return (
    <nav
      aria-label={t("main")}
      data-testid={tabs ? "mobile-nav" : "main-nav"}
      className={tabs ? s.tabs : s.links}
    >
      {LINKS[role].map((key) => {
        const href = HREF[key];
        const active = isActive(pathname, href, role);
        const unread = key === "messages" ? messagesUnread : 0;
        return (
          <Link key={key} href={href} aria-current={active ? "page" : undefined}>
            {tabs ? t(`short.${key}`) : t(key)}
            {active ? (
              <span aria-hidden="true" className={s.period}>
                .
              </span>
            ) : unread > 0 ? (
              <>
                {" "}
                <span
                  className={s.count}
                  data-testid={tabs ? "tab-messages-badge" : "nav-messages-badge"}
                >
                  {unread > 9 ? "9+" : unread}
                </span>
              </>
            ) : null}
          </Link>
        );
      })}
      {isAdmin && !tabs ? <Link href="/admin">{t("admin")}</Link> : null}
    </nav>
  );
}

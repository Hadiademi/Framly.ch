"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { linkClass } from "@/components/kit/text";
import { formatMessageTime } from "@/lib/format";
import type { ConversationSummary } from "@/lib/actions/messages";
import s from "./messages.module.css";

/** The conversations, newest first: who, when (or how many new ones), and the
 *  last thing that was said. The open one carries the red period. */
export function ConversationList({
  conversations,
}: {
  conversations: ConversationSummary[];
}) {
  const t = useTranslations("messages");
  const locale = useLocale();
  const pathname = usePathname();
  const [onlyUnread, setOnlyUnread] = useState(false);

  // The one on the screen is being read right now.
  const isOpen = (c: ConversationSummary) => pathname === `/messages/${c.id}`;
  const isUnread = (c: ConversationSummary) => c.unread && !isOpen(c);
  const unread = conversations.filter(isUnread).length;
  const shown = onlyUnread ? conversations.filter(isUnread) : conversations;

  function preview(c: ConversationSummary): string {
    if (!c.lastIsPhoto && !c.lastBody) return t("nothingYet");
    const text = c.lastBody || t("photoAlt");
    return c.lastMine ? t("fromMe", { text }) : text;
  }

  return (
    <>
      {onlyUnread || (unread > 0 && unread < conversations.length) ? (
        <button
          type="button"
          className={`${linkClass} mt-1`}
          onClick={() => setOnlyUnread(!onlyUnread)}
        >
          {onlyUnread ? t("showAll") : t("showUnread")}
        </button>
      ) : null}
      {shown.length === 0 ? <p className="py-6 text-mute">{t("noUnread")}</p> : null}
      <ul className={s.rows}>
        {shown.map((c) => {
          // Which shoot it is about: with two for the same person, and as long
          // as nothing has been said.
          const several = conversations.filter((o) => o.otherId === c.otherId).length > 1;
          const showTitle = several || (!c.lastIsPhoto && !c.lastBody);
          // "Lena K." already ends in the period that turns red.
          const ownPeriod = c.otherName.endsWith(".");
          return (
            <li key={c.id}>
              <Link
                href={`/messages/${c.id}`}
                data-testid="conversation-row"
                data-unread={isUnread(c) || undefined}
                aria-current={isOpen(c) ? "page" : undefined}
                className={s.row}
              >
                <span className={s.line}>
                  <span className={s.name}>
                    {ownPeriod ? c.otherName.slice(0, -1) : c.otherName}
                    <span data-own={ownPeriod || undefined} aria-hidden={!ownPeriod}>
                      .
                    </span>
                  </span>
                  {isUnread(c) ? (
                    <span className={`${s.when} ${s.new}`} data-testid="conversation-unread-dot">
                      {t("newCount", { count: c.unreadCount })}
                    </span>
                  ) : (
                    <span className={s.when}>{formatMessageTime(c.lastMessageAt, locale)}</span>
                  )}
                </span>
                {showTitle && c.shootTitle ? (
                  <span className={`block ${s.preview}`}>{c.shootTitle}</span>
                ) : null}
                <span className={`block ${s.preview}`}>{preview(c)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

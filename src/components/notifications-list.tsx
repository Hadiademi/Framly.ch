"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  getNotificationsPage,
  markNotificationsRead,
  type NotificationEntry,
} from "@/lib/actions/notifications";
import { hrefFor } from "@/lib/notifications-href";
import { announceNotificationsRead } from "@/lib/notifications-events";
import { daysOf, type Days } from "@/lib/notification-days";
import { formatCHF, formatClockTime, formatMessageTime, regionTag } from "@/lib/format";
import { linkClass, Title } from "@/components/kit/text";
import { budgetText } from "@/components/kit/words";
import { EmptyState } from "@/components/ui/empty-state";
import s from "./notifications.module.css";

/** Kinds that read better as a sentence with the other side's name in it. */
const NAMED = new Set<NotificationEntry["type"]>([
  "bid_withdrawn",
  "message_received",
  "bid_accepted",
  "shoot_invitation",
  "review_received",
]);
const WITH_AMOUNT = new Set<NotificationEntry["type"]>(["bid_received", "bid_updated"]);

/** `known` keeps what it says: a refresh must not take the red dots away. */
function merge(known: NotificationEntry[], more: NotificationEntry[]): NotificationEntry[] {
  const ids = new Set(known.map((n) => n.id));
  const fresh = more.filter((n) => !ids.has(n.id));
  if (fresh.length === 0) return known;
  return [...known, ...fresh].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Everything that happened, by day. Opening the page marks it all as read;
 * the red dots stay for this visit, so it is still clear what was new.
 */
export function NotificationsList({
  latest,
  hasMore: moreAtFirst,
  unread,
  openedAt,
}: {
  /** The first page; the bell refreshes it when something arrives. */
  latest: NotificationEntry[];
  hasMore: boolean;
  /** How many are unread in all, further pages included. */
  unread: number;
  openedAt: string;
}) {
  const t = useTranslations("notifications");
  const tKit = useTranslations("kit");
  const locale = useLocale();

  const [items, setItems] = useState(latest);
  const [from, setFrom] = useState(latest);
  if (from !== latest) {
    setFrom(latest);
    setItems(merge(items, latest));
  }
  const [since] = useState(openedAt);
  const [hasMore, setHasMore] = useState(moreAtFirst);
  const [loading, setLoading] = useState(false);

  // On opening, and again for whatever comes in while the page is open.
  const newest = items[0]?.id;
  useEffect(() => {
    if (!newest) return;
    void markNotificationsRead().then((res) => {
      // The bell lives in the layout and has to be told.
      if (res.ok) announceNotificationsRead(0);
    });
  }, [newest]);

  async function loadMore() {
    setLoading(true);
    try {
      const page = await getNotificationsPage({ offset: items.length });
      setItems((prev) => merge(prev, page.items));
      setHasMore(page.hasMore);
    } finally {
      setLoading(false);
    }
  }

  // Further pages arrive after this visit has marked them as read.
  const isNew = (n: NotificationEntry) => !n.readAt || n.readAt >= since;
  const now = useMemo(() => new Date(since), [since]);

  const groups: { days: Days; items: NotificationEntry[] }[] = [];
  for (const item of items) {
    const days = daysOf(item.createdAt, now);
    const last = groups.at(-1);
    if (last?.days === days) last.items.push(item);
    else groups.push({ days, items: [item] });
  }

  /** "Zwei neue seit gestern." */
  function second(): string {
    const fresh = items.filter(isNew);
    const oldest = fresh.at(-1);
    if (!oldest) return t("allSeen");
    const count = t("newCount", { count: Math.max(unread, fresh.length) });
    const days = daysOf(oldest.createdAt, now);
    if (unread > fresh.length || (days !== "today" && days !== "yesterday"))
      return t("newOnly", { count });
    return days === "today" ? t("newToday", { count }) : t("newSinceYesterday", { count });
  }

  function heading(days: Days): string {
    if (days === "today" || days === "yesterday" || days === "week") return t(days);
    return new Intl.DateTimeFormat(regionTag(locale), {
      month: "long",
      year: days.slice(0, 4) === since.slice(0, 4) ? undefined : "numeric",
      timeZone: "UTC",
    }).format(new Date(`${days}-01T00:00:00Z`));
  }

  function when(iso: string, days: Days): string {
    if (days === "today" || days === "yesterday") return formatClockTime(iso);
    if (days !== "week") return formatMessageTime(iso, locale, now);
    return new Intl.DateTimeFormat(regionTag(locale), {
      weekday: "long",
      timeZone: "Europe/Zurich",
    }).format(new Date(iso));
  }

  function what(n: NotificationEntry): string {
    if (n.type === "shoot_match" && n.city) return t("matchIn", { city: n.city });
    if (n.name && n.amountChf && WITH_AMOUNT.has(n.type))
      return t(`named.${n.type as "bid_received"}`, {
        name: n.name,
        amount: formatCHF(n.amountChf),
      });
    if (n.name && NAMED.has(n.type))
      return t(`named.${n.type as "message_received"}`, { name: n.name });
    return t(n.type);
  }

  function about(n: NotificationEntry): string | null {
    if (n.type !== "shoot_match" || !n.title) return n.title;
    return `${n.title}, ${budgetText(tKit, n.budgetMinChf, n.budgetMaxChf)}`;
  }

  if (items.length === 0) {
    return (
      <div>
        <Title>{t("heading")}</Title>
        <EmptyState title={t("empty")} description={t("emptyHint")} />
      </div>
    );
  }

  return (
    <div className={s.page}>
      <div>
        <Title second={second()}>{t("heading")}</Title>
      </div>
      <div>
        {groups.map(({ days, items }) => (
          <section key={days} className={s.group}>
            <h2 className={s.days}>{heading(days)}</h2>
            <ul>
              {items.map((n) => (
                <li key={n.id}>
                  <Link href={hrefFor(n)} className={s.row} data-new={isNew(n) || undefined}>
                    <span>
                      <span className={s.what}>
                        {isNew(n) ? <span className="sr-only">{t("new")}: </span> : null}
                        {what(n)}
                      </span>
                      <span className={s.about}>{about(n)}</span>
                    </span>
                    <time dateTime={n.createdAt} className={s.when}>
                      {when(n.createdAt, days)}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {hasMore ? (
          <button
            type="button"
            className={`${linkClass} mt-4`}
            disabled={loading}
            data-testid="load-more"
            onClick={loadMore}
          >
            {t("loadMore")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { getRealtimeClient } from "@/lib/supabase/realtime";
import type { NotificationItem } from "@/lib/actions/notifications";
import { hrefFor } from "@/lib/notifications-href";
import { NOTIFICATIONS_READ_EVENT } from "@/lib/notifications-events";
import {
  applyCountPrefix,
  pageShowsIt,
  shouldRefreshFor,
} from "@/lib/live-updates";
import { useToast, type ToastOptions } from "@/components/ui/toaster";
import s from "./shell.module.css";

/** Good news gets the check; everything else (a review can be 1★) is info. */
const SUCCESS_TYPES = new Set<NotificationItem["type"]>([
  "bid_accepted",
  "verification_approved",
]);

type Details = Pick<NotificationItem, "title" | "conversationId">;

/** The realtime row carries ids only: resolve the shoot title (and, for a
 *  message, its conversation) so the toast can name it. */
async function lookupDetails({ shootId, type }: NotificationItem): Promise<Details> {
  if (!shootId) return { title: null, conversationId: null };
  const supabase = createBrowserClient();
  const [{ data: shoot }, { data: conversation }] = await Promise.all([
    supabase.from("shoots").select("title").eq("id", shootId).maybeSingle(),
    type === "message_received"
      ? supabase.from("conversations").select("id").eq("shoot_id", shootId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return { title: shoot?.title ?? null, conversationId: conversation?.id ?? null };
}

/**
 * The bell in the header: leads to the notifications, with a red dot while
 * there are unread ones. It also announces live ones: a toast, the count in
 * the tab title, and a refresh of the page they make stale.
 */
export function NotificationBell({
  userId,
  initialUnread,
}: {
  userId: string;
  initialUnread: number;
}) {
  const t = useTranslations("notifications");
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The realtime handler is set up once per user; it reads the latest
  // page / translator / toast through refs instead of re-subscribing.
  const live = useRef({ pathname, router, toast, t });
  useEffect(() => {
    live.current = { pathname, router, toast, t };
  });

  // ── Realtime: live notifications for this user ─────────────────────
  useEffect(() => {
    // Shared realtime client (one websocket per tab), authorized with the user
    // token in the module. RLS on `notifications` filters by auth.uid(), which
    // requires the user token, not the anon key.
    const rt = getRealtimeClient();
    let cancelled = false;

    function onInsert(payload: { new: Record<string, unknown> }) {
      const row = payload.new as {
        id: string;
        type: NotificationItem["type"];
        shoot_id: string | null;
        read_at: string | null;
        created_at: string;
      };
      const item: NotificationItem = {
        id: row.id,
        type: row.type,
        shootId: row.shoot_id,
        // Realtime payload has no conversation id; the inbox is the fallback.
        conversationId: null,
        title: null,
        readAt: row.read_at,
        createdAt: row.created_at,
      };
      setUnread((u) => u + 1);
      void enrichAndAnnounce(item);
    }

    async function enrichAndAnnounce(item: NotificationItem) {
      const details = await lookupDetails(item);
      if (cancelled) return;
      const enriched = { ...item, ...details };

      const { pathname, toast, t } = live.current;
      // No toast when the page already says it: reading the messages, or on
      // the page the refresh below updates with its own feedback (the offer
      // appears marked "new", the won / verified moment opens).
      const reading =
        enriched.type === "message_received" && pathname.startsWith("/messages");
      if (!reading && !pageShowsIt(pathname, enriched.type, enriched.shootId)) {
        const options: ToastOptions = {
          variant: SUCCESS_TYPES.has(enriched.type) ? "success" : "info",
          description: enriched.title ?? undefined,
          action: { label: t("view"), href: hrefFor(enriched) },
        };
        toast(t(enriched.type), options);
      }
      // Bring the open page up to date — debounced for bursts, and checked
      // again when it fires, in case the user moved on to a form meanwhile.
      if (shouldRefreshFor(pathname, enriched.shootId)) {
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        refreshTimer.current = setTimeout(() => {
          const now = live.current;
          if (shouldRefreshFor(now.pathname, enriched.shootId)) now.router.refresh();
        }, 400);
      }
    }

    const channel = rt.channel(`notif:${userId}`).on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      },
      onInsert
    );

    (async () => {
      const { data } = await createBrowserClient().auth.getSession();
      if (cancelled || !data.session) return;
      await rt.realtime.setAuth(data.session.access_token);
      channel.subscribe();
    })();

    return () => {
      cancelled = true;
      // Remove only THIS channel — never disconnect the shared socket, which
      // other components' channels multiplex over.
      rt.removeChannel(channel);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [userId]);

  // Unread count in the tab title — "(2) Framly" — and on the installed
  // app's icon. Next rewrites <title> on navigation, so re-apply whenever the
  // head changes (idempotent, so it never loops).
  const titlePrefix = useRef("");
  useEffect(() => {
    const apply = () => {
      const next = applyCountPrefix(document.title, titlePrefix.current, unread);
      titlePrefix.current = next.prefix;
      if (document.title !== next.title) document.title = next.title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    const nav = appBadgeNavigator();
    (unread > 0 ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.())?.catch(() => {});
    return () => observer.disconnect();
  }, [unread]);

  // Leaving the app shell (sign-out): take the count off the title and icon.
  useEffect(() => {
    return () => {
      document.title = applyCountPrefix(document.title, titlePrefix.current, 0).title;
      titlePrefix.current = "";
      appBadgeNavigator().clearAppBadge?.()?.catch(() => {});
    };
  }, []);

  // Reading happens on other pages; the bell stays mounted across navigation,
  // so it has to be told.
  useEffect(() => {
    function onRead(e: Event) {
      setUnread((e as CustomEvent<number>).detail);
    }
    window.addEventListener(NOTIFICATIONS_READ_EVENT, onRead);
    return () => window.removeEventListener(NOTIFICATIONS_READ_EVENT, onRead);
  }, []);

  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? t("bellUnread", { count: unread }) : t("title")}
      data-testid="notification-bell"
      className={s.symbol}
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden="true"
      >
        <path d="M6 16V10.5a6 6 0 0 1 12 0V16l1.6 2.2H4.4z" />
        <path d="M10 21h4" />
      </svg>
      {unread > 0 ? <i data-testid="notification-badge" /> : null}
    </Link>
  );
}

/** Badging API (installed PWA icon); absent in most desktop browsers. */
function appBadgeNavigator() {
  return navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
}

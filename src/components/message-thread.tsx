"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { getRealtimeClient } from "@/lib/supabase/realtime";
import { downscaleImage } from "@/lib/image-downscale";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { linkClass, TextLink } from "@/components/kit/text";
import { MessageBubble, type LocalMessage } from "@/components/message-bubble";
import { MessageComposer } from "@/components/message-composer";
import {
  sendMessage,
  sendImageMessage,
  getMessageImageUrl,
  markConversationRead,
  getThread,
  loadEarlierMessages,
  blockUser,
  unblockUser,
  type ThreadData,
  type ThreadMessage,
} from "@/lib/actions/messages";
import { errorKey } from "@/lib/error-messages";
import { formatLongDate, zurichDayKey } from "@/lib/format";
import { announceNotificationsRead } from "@/lib/notifications-events";
import s from "./messages.module.css";

/** Marks the conversation read, and tells the bell what is left. */
async function markRead(conversationId: string) {
  const res = await markConversationRead(conversationId);
  if (res.ok) announceNotificationsRead(res.notificationsLeft);
}

/** Messages of one person within this window read as one. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;
/** How close to the bottom (px) still counts as "following along". */
const NEAR_BOTTOM_PX = 120;
/** Mirrors the server's limit, after the photo was made smaller. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const minutesApart = (a: ThreadMessage, b: ThreadMessage) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** One conversation: what it is about, the messages, and the line to write on. */
export function MessageThread({
  thread,
  picture,
  details,
  otherIsPhotographer,
}: {
  thread: ThreadData;
  /** The shoot's photo, or its place on the map. */
  picture: ReactNode;
  /** Place, date and where the booking stands; null when the shoot is hidden. */
  details: string | null;
  /** Clients can open the photographer's profile; there is none the other way. */
  otherIsPhotographer: boolean;
}) {
  const t = useTranslations("messages");
  const tErr = useTranslations("errors");
  const tc = useTranslations("confirm");
  const { confirm } = useConfirm();
  const locale = useLocale();

  const [messages, setMessages] = useState<LocalMessage[]>(thread.messages);
  const [iBlocked, setIBlocked] = useState(thread.iBlocked);
  const [blocking, setBlocking] = useState(false);
  const [hasNew, setHasNew] = useState(false);
  const [hasMore, setHasMore] = useState(thread.hasMore);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<string | null>(null);
  // Kept live below, so "gelesen" appears the moment the other side reads.
  const [otherLastReadAt, setOtherLastReadAt] = useState(thread.otherLastReadAt);

  const [{ today, yesterday }] = useState(() => ({
    today: zurichDayKey(new Date().toISOString()),
    yesterday: zurichDayKey(new Date(Date.now() - 86_400_000).toISOString()),
  }));

  const log = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  /** Messages leave one after the other, so they arrive in the order written. */
  const outbox = useRef(Promise.resolve());
  const opened = useRef(false);

  const reason = (code: string) =>
    code === "limit_reached" ? t("limitReached") : tErr(errorKey(code));

  function scrollToEnd() {
    const el = log.current;
    if (!el) return;
    // Glides over a message or two; a long way is a jump, not a ride.
    const smooth =
      opened.current &&
      el.scrollHeight - el.scrollTop < 3 * el.clientHeight &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }

  // ── Reading ─────────────────────────────────────────────────────

  useEffect(() => {
    void markRead(thread.id);
  }, [thread.id]);

  useEffect(() => {
    // One socket per tab, shared; this thread opens its own channel on it.
    const rt = getRealtimeClient();
    let cancelled = false;

    async function addImageUrl(id: string) {
      const res = await getMessageImageUrl(id);
      if (cancelled || !res) return;
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, imageUrl: res.url } : m)));
    }

    const channel = rt
      .channel(`thread:${thread.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${thread.id}`,
        },
        ({ new: row }) => {
          const message: LocalMessage = {
            id: row.id,
            senderId: row.sender_id,
            body: row.body,
            createdAt: row.created_at,
            imagePath: row.image_path,
            imageUrl: null,
          };
          const mine = message.senderId === thread.meId;
          setMessages((prev) => {
            if (prev.some((m) => m.id === message.id)) return prev;
            // The echo of my own message can be faster than the answer to
            // sending it: it takes the place of the bubble still on its way.
            const waiting = mine
              ? prev.find(
                  (m) =>
                    m.status === "sending" &&
                    (message.imagePath ? !!m.photo : m.body === message.body)
                )
              : undefined;
            return waiting
              ? prev.map((m) => (m === waiting ? { ...message, photo: waiting.photo } : m))
              : [...prev, message];
          });
          if (message.imagePath) void addImageUrl(message.id);
          if (mine) return;
          void markRead(thread.id);
          if (!following.current) setHasNew(true);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversations",
          filter: `id=eq.${thread.id}`,
        },
        ({ new: row }) => {
          const readAt: string | null =
            row.client_id === thread.otherId
              ? row.client_last_read_at
              : row.photographer_last_read_at;
          // Never backwards: events can arrive out of order.
          setOtherLastReadAt((prev) => (readAt && (!prev || readAt > prev) ? readAt : prev));
        }
      );

    (async () => {
      const { data } = await createBrowserClient().auth.getSession();
      if (cancelled || !data.session) return;
      await rt.realtime.setAuth(data.session.access_token);
      channel.subscribe(async (status) => {
        // A phone in the pocket loses the socket and its token runs out: take
        // a fresh one and fetch what was missed meanwhile.
        if (cancelled || (status !== "CHANNEL_ERROR" && status !== "TIMED_OUT")) return;
        const { data: now } = await createBrowserClient().auth.getSession();
        if (now.session) await rt.realtime.setAuth(now.session.access_token);
        const fresh = await getThread(thread.id);
        if (cancelled || !fresh) return;
        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id));
          const missed = fresh.messages.filter((m) => !known.has(m.id));
          return missed.length ? [...prev, ...missed] : prev;
        });
      });
    })();

    return () => {
      cancelled = true;
      // Only this channel: others share the socket.
      rt.removeChannel(channel);
    };
  }, [thread.id, thread.meId, thread.otherId]);

  // Opens at the newest message without a ride through the history. After
  // that it only follows while the reader is at the end, or wrote it.
  const last = messages.at(-1);
  useEffect(() => {
    if (following.current || last?.senderId === thread.meId) scrollToEnd();
    opened.current = true;
    // Keyed on the newest message; who wrote it belongs to it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.id]);

  const onScroll = useCallback(() => {
    const el = log.current;
    if (!el) return;
    following.current = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX;
    if (following.current) setHasNew(false);
  }, []);

  async function loadEarlier() {
    const el = log.current;
    if (loadingEarlier || !el || messages.length === 0) return;
    setLoadingEarlier(true);
    try {
      const page = await loadEarlierMessages(thread.id, messages[0].createdAt, messages[0].id);
      // The place being read stays where it is while the list grows above it.
      const fromEnd = el.scrollHeight - el.scrollTop;
      if (page?.messages.length) {
        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id));
          return [...page.messages.filter((m) => !known.has(m.id)), ...prev];
        });
        requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight - fromEnd;
        });
      }
      setHasMore(page?.hasMore ?? false);
    } finally {
      setLoadingEarlier(false);
    }
  }

  // ── Writing ─────────────────────────────────────────────────────

  /** Sends a bubble that is already on the screen, for the first or the next time. */
  async function deliver(message: LocalMessage) {
    const fail = (why: string) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === message.id ? { ...m, status: "failed", error: why } : m))
      );
    try {
      let res: Awaited<ReturnType<typeof sendMessage>>;
      if (message.photo) {
        const form = new FormData();
        form.append("file", message.photo.blob, "photo.jpg");
        res = await sendImageMessage(thread.id, form);
      } else {
        res = await sendMessage(thread.id, { body: message.body });
      }
      if (!res.ok) return fail(reason(res.error));
      const sent = { ...res.message, photo: message.photo };
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id)
          ? prev.filter((m) => m.id !== message.id) // its echo was faster
          : prev.map((m) => (m.id === message.id ? sent : m))
      );
    } catch {
      fail(tErr("generic"));
    }
  }

  function add(content: { body: string } | { photo: NonNullable<LocalMessage["photo"]> }) {
    const message: LocalMessage = {
      id: `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      senderId: thread.meId,
      createdAt: new Date().toISOString(),
      body: "",
      imagePath: null,
      imageUrl: null,
      status: "sending",
      ...content,
    };
    setError(null);
    setHasNew(false);
    setMessages((prev) => [...prev, message]);
    outbox.current = outbox.current.then(() => deliver(message));
  }

  async function addPhoto(file: File) {
    if (!file.type.startsWith("image/")) return setError(t("imageInvalid"));
    const blob = await downscaleImage(file);
    if (blob.size > MAX_IMAGE_BYTES) return setError(t("imageTooLarge"));
    add({ photo: { blob, url: URL.createObjectURL(blob) } });
  }

  function retry(message: LocalMessage) {
    // Two quick taps must not send it twice.
    if (message.status === "sending") return;
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, status: "sending", error: undefined } : m))
    );
    void deliver(message);
  }

  function discard(message: LocalMessage) {
    if (message.photo) URL.revokeObjectURL(message.photo.url);
    setMessages((prev) => prev.filter((m) => m.id !== message.id));
  }

  async function toggleBlock() {
    if (!iBlocked) {
      const sure = await confirm({
        title: tc("blockTitle", { name: thread.otherName }),
        body: tc("blockBody"),
        confirmLabel: t("block"),
        tone: "danger",
      });
      if (!sure) return;
    }
    setBlocking(true);
    setError(null);
    const res = await (iBlocked ? unblockUser : blockUser)(thread.otherId);
    if (res.ok) setIBlocked(!iBlocked);
    // Must be loud: whoever blocks someone has to know when it did not work.
    else setError(tErr(errorKey(res.error)));
    setBlocking(false);
  }

  // ── On the screen ───────────────────────────────────────────────

  const rows = useMemo(() => {
    const readUpTo = otherLastReadAt
      ? messages.findLast(
          (m) => m.senderId === thread.meId && !m.status && m.createdAt <= otherLastReadAt
        )?.id
      : undefined;
    const sameGroup = (a?: LocalMessage, b?: LocalMessage) =>
      !!a &&
      !!b &&
      a.senderId === b.senderId &&
      zurichDayKey(a.createdAt) === zurichDayKey(b.createdAt) &&
      minutesApart(a, b) < GROUP_WINDOW_MS;
    return messages.map((message, i) => {
      const day = zurichDayKey(message.createdAt);
      const before = messages[i - 1];
      return {
        message,
        day: before && zurichDayKey(before.createdAt) === day ? null : day,
        follows: sameGroup(before, message),
        showTime: !sameGroup(message, messages[i + 1]),
        read: message.id === readUpTo,
      };
    });
  }, [messages, otherLastReadAt, thread.meId]);

  const dayName = (day: string) =>
    day === today
      ? t("today")
      : day === yesterday
        ? t("yesterday")
        : formatLongDate(day, locale);

  const blockButton = (testId?: string) => (
    <button
      type="button"
      data-testid={testId}
      className={linkClass}
      disabled={blocking}
      onClick={toggleBlock}
    >
      {iBlocked ? t("unblock") : t("block")}
    </button>
  );

  return (
    <>
      <h1 className="sr-only lg:hidden">{t("conversationLabel", { name: thread.otherName })}</h1>
      <div className={s.phoneBar}>
        <TextLink href="/messages">{t("allMessages")}</TextLink>
        {blockButton()}
      </div>
      <div className={s.about}>
        <div className={s.picture}>{picture}</div>
        <div className="min-w-0">
          <h2 className={s.shoot}>
            {details && thread.shootTitle ? (
              <Link href={`/shoots/${thread.shootId}`}>{thread.shootTitle}</Link>
            ) : (
              thread.shootTitle
            )}
          </h2>
          {details ? <p className={s.with}>{details}</p> : null}
          <p className={s.with}>
            {t.rich("with", {
              name: thread.otherName,
              link: (name) =>
                otherIsPhotographer ? (
                  <Link href={`/photographers/${thread.otherId}`}>{name}</Link>
                ) : (
                  name
                ),
            })}
          </p>
        </div>
        <div className={s.block}>{blockButton("thread-block-toggle")}</div>
      </div>

      <div className={s.logFrame}>
        <div
          ref={log}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-label={t("conversationLabel", { name: thread.otherName })}
          // A region that scrolls has to be reachable by keyboard; role="log"
          // is missing from the rule's list of interactive roles.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className={s.log}
        >
          {hasMore ? (
            <p className="pb-2 text-center">
              <button
                type="button"
                className={linkClass}
                disabled={loadingEarlier}
                onClick={loadEarlier}
              >
                {loadingEarlier ? t("loadingEarlier") : t("loadEarlier")}
              </button>
            </p>
          ) : null}
          {messages.length === 0 ? <p className={s.day}>{t("threadEmpty")}</p> : null}
          {rows.map(({ message, day, ...row }) => (
            <MessageRow key={message.id} day={day && dayName(day)}>
              <MessageBubble
                {...row}
                message={message}
                mine={message.senderId === thread.meId}
                author={message.senderId === thread.meId ? t("you") : thread.otherName}
                onZoom={setZoomed}
                onRetry={() => retry(message)}
                onDiscard={() => discard(message)}
              />
            </MessageRow>
          ))}
        </div>
        {hasNew ? (
          <Button type="button" className={s.toNew} onClick={scrollToEnd}>
            {t("newMessages")}
          </Button>
        ) : null}
      </div>

      {iBlocked || thread.blockedByThem ? (
        <p className={s.closed}>{iBlocked ? t("blockedNotice") : t("blockedByNotice")}</p>
      ) : (
        <MessageComposer
          draftKey={`${thread.meId}:${thread.id}`}
          placeholder={t("placeholder", {
            // Clients are people: the first name. Photographers are a studio.
            name: otherIsPhotographer ? thread.otherName : thread.otherName.split(" ")[0],
          })}
          error={error}
          onSend={(body) => add({ body })}
          onPhoto={addPhoto}
        />
      )}
      {zoomed ? (
        <ImageLightbox src={zoomed} alt={t("photoAlt")} onClose={() => setZoomed(null)} />
      ) : null}
    </>
  );
}

function MessageRow({ day, children }: { day: string | null; children: ReactNode }) {
  return (
    <>
      {day ? <p className={s.day}>{day}</p> : null}
      {children}
    </>
  );
}

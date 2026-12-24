"use client";

import { useTranslations } from "next-intl";
import { ReportButton } from "@/components/report-button";
import { linkClass } from "@/components/kit/text";
import { Spinner } from "@/components/ui/spinner";
import type { ThreadMessage } from "@/lib/actions/messages";
import { formatClockTime } from "@/lib/format";
import s from "./messages.module.css";

/** A message on the screen: a server row, or one of mine that is on its way
 *  or did not arrive. Those carry a temporary id until the server row is in. */
export type LocalMessage = ThreadMessage & {
  status?: "sending" | "failed";
  /** Why it failed, in the reader's language. */
  error?: string;
  /** The photo I just picked: shown at once, and sent again on a retry. */
  photo?: { blob: Blob; url: string };
};

export function MessageBubble({
  message: m,
  mine,
  author,
  follows,
  showTime,
  read,
  onZoom,
  onRetry,
  onDiscard,
}: {
  message: LocalMessage;
  mine: boolean;
  /** Who says it, for screen readers. */
  author: string;
  /** Belongs to the message above: same person, a moment later. */
  follows: boolean;
  showTime: boolean;
  /** The newest message of mine that the other side has read. */
  read: boolean;
  onZoom: (src: string) => void;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const t = useTranslations("messages");
  const time = formatClockTime(m.createdAt);
  const src = m.photo?.url ?? m.imageUrl;

  return (
    <div
      className={s.message}
      data-mine={mine || undefined}
      data-follows={follows || undefined}
      data-status={m.status}
    >
      <span className="sr-only">{author}: </span>
      {m.imagePath || m.photo ? (
        <button
          type="button"
          className={s.photo}
          aria-label={t("photoAlt")}
          disabled={!src}
          onClick={() => src && onZoom(src)}
        >
          {src ? (
            // A signed URL that changes on every load: nothing to cache or resize.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" decoding="async" />
          ) : (
            <Spinner />
          )}
        </button>
      ) : null}
      {m.body ? <p className={s.bubble}>{m.body}</p> : null}

      {m.status === "failed" ? (
        <div role="alert" className={`${s.under} ${s.failed}`}>
          <span>{m.error}</span>
          <button type="button" className={linkClass} onClick={onRetry}>
            {t("retry")}
          </button>
          <button type="button" className={linkClass} onClick={onDiscard}>
            {t("discard")}
          </button>
        </div>
      ) : showTime || read ? (
        <div className={s.under}>
          <span>{read ? t("readAt", { time }) : time}</span>
          {mine ? null : (
            <div className={s.report}>
              <ReportButton targetType="message" targetId={m.id} compact />
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { linkClass } from "@/components/kit/text";
import s from "./messages.module.css";

/** What was typed and not sent, per conversation, until the page is reloaded. */
const drafts = new Map<string, string>();

/** One line, and the most the field grows to (four) before it scrolls. */
const LINE = 27;
const MAX_HEIGHT = 4 * LINE;

/** The line at the foot of a conversation: write, add a photo, send. */
export function MessageComposer({
  draftKey,
  placeholder,
  error,
  onSend,
  onPhoto,
}: {
  draftKey: string;
  placeholder: string;
  error: string | null;
  onSend: (text: string) => void;
  onPhoto: (file: File) => void;
}) {
  const t = useTranslations("messages");
  const [text, setText] = useState(() => drafts.get(draftKey) ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);

  // As tall as what is written in it.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = `${LINE}px`;
    // An empty field stays one line high, whatever its placeholder needs.
    if (text) el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  function write(value: string) {
    setText(value);
    if (value) drafts.set(draftKey, value);
    else drafts.delete(draftKey);
  }

  function send() {
    field.current?.focus();
    const body = text.trim();
    if (!body) return;
    // The text lives on in its bubble, which can be sent again if this fails.
    write("");
    onSend(body);
  }

  return (
    <form
      className={s.composer}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {error ? (
        <p role="alert" className="pb-1 text-[15px] text-accent">
          {error}
        </p>
      ) : null}
      <div className={s.write}>
        <label className={s.input}>
          <span className="sr-only">{t("inputLabel")}</span>
          <textarea
            ref={field}
            data-testid="message-input"
            value={text}
            placeholder={placeholder}
            maxLength={4000}
            rows={1}
            enterKeyHint="send"
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends with a mouse at hand; under a thumb it is a new line,
              // and an unfinished Japanese or accented character needs it too.
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              if (!window.matchMedia("(pointer: fine)").matches) return;
              e.preventDefault();
              send();
            }}
          />
        </label>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          data-testid="message-image-input"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = ""; // the same file can be picked again
            if (picked) onPhoto(picked);
          }}
        />
        <button
          type="button"
          data-testid="message-attach"
          className={`${linkClass} mb-1.5`}
          aria-label={t("attachPhoto")}
          onClick={() => file.current?.click()}
        >
          {t("photoAlt")}
        </button>
        <Button
          type="submit"
          size="lg"
          className="max-lg:!w-auto max-lg:!px-5"
          data-testid="message-send"
        >
          {t("send")}
        </Button>
      </div>
    </form>
  );
}

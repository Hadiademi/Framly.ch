"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import s from "./kit.module.css";

export type Choice = {
  value: string;
  label: string;
  /** Leads to the page with this choice made; without it, `onPick` is called. */
  href?: string;
};

export const sentenceClass = s.sentence;
/** A line of `quiet` words below the sentence. */
export const pickRowClass = s.pickRow;
export const wordsClass = s.words;
export const wordClass = s.word;

/**
 * A word in a sentence that opens the other words it could be: "Ich suche
 * [alles] in der Nähe von [Chur]". Closes on Escape, on a choice and when the
 * focus or a click goes elsewhere.
 */
export function PickWord({
  label,
  ariaLabel,
  value,
  choices,
  onPick,
  testId,
  quiet = false,
  children,
}: {
  /** The word in the sentence. */
  label: ReactNode;
  /** What is being chosen, for screen readers ("Art des Shoots"). */
  ariaLabel: string;
  value: string;
  choices: readonly Choice[];
  onPick?: (value: string) => void;
  testId?: string;
  /** Looks like a text link: for the finer choices beside the sentence. */
  quiet?: boolean;
  /** Something of its own above the choices, e.g. a place search. */
  children?: (close: () => void) => ReactNode;
}) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    document.getElementById(`${id}-button`)?.focus();
  }

  return (
    <span
      ref={root}
      role="presentation"
      className={s.pick}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close();
        }
      }}
      onBlur={(e) => {
        // null: the window itself lost the focus, not the panel.
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        id={`${id}-button`}
        type="button"
        className={quiet ? s.link : s.pickButton}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        data-testid={testId}
        onClick={() => setOpen(!open)}
      >
        <span className="sr-only">{ariaLabel}: </span>
        {label}
      </button>
      {open ? (
        <span
          id={`${id}-panel`}
          role="group"
          aria-label={ariaLabel}
          className={s.pickPanel}
          data-testid={testId ? `${testId}-panel` : undefined}
        >
          {children?.(close)}
          {choices.map((c) => {
            const chosen = c.value === value;
            const content = (
              <>
                {c.label}
                <span aria-hidden="true">.</span>
              </>
            );
            const testIdOf = testId ? `${testId}-${c.value || "all"}` : undefined;
            return c.href ? (
              <Link
                key={c.value}
                href={c.href}
                scroll={false}
                className={s.option}
                aria-current={chosen ? "true" : undefined}
                data-testid={testIdOf}
                onClick={close}
              >
                {content}
              </Link>
            ) : (
              <button
                key={c.value}
                type="button"
                className={s.option}
                aria-pressed={chosen}
                data-testid={testIdOf}
                onClick={() => {
                  onPick?.(c.value);
                  close();
                }}
              >
                {content}
              </button>
            );
          })}
        </span>
      ) : null}
    </span>
  );
}

/** Two to four choices side by side, one of them on. */
export function Segments({
  label,
  value,
  choices,
  onPick,
  testId,
  className = "",
}: {
  label: string;
  value: string;
  choices: readonly Choice[];
  onPick?: (value: string) => void;
  testId?: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`${s.segments} ${className}`} data-testid={testId}>
      {choices.map((c) => {
        const chosen = c.value === value;
        const testIdOf = testId ? `${testId}-${c.value}` : undefined;
        return c.href ? (
          <Link
            key={c.value}
            href={c.href}
            scroll={false}
            aria-current={chosen ? "true" : undefined}
            data-testid={testIdOf}
          >
            {c.label}
          </Link>
        ) : (
          <button
            key={c.value}
            type="button"
            aria-pressed={chosen}
            data-testid={testIdOf}
            onClick={() => onPick?.(c.value)}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

/** On or off, said in words beside a dot. */
export function Switch({
  checked,
  onChange,
  label,
  on,
  off,
  disabled,
  testId,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** The words for the two states ("An", "Aus"). */
  on: string;
  off: string;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-testid={testId}
      className={s.switch}
      onClick={() => onChange(!checked)}
    >
      {checked ? on : off}
    </button>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { errorKey } from "@/lib/error-messages";
import s from "./profile.module.css";

/**
 * Open or closed, with the focus back on the button once it is closed. `root`
 * goes on the element around both.
 */
export function useTurn<T extends HTMLElement>() {
  const root = useRef<T>(null);
  const [turn, setTurn] = useState<{ open: boolean; by?: "reader" | "address" }>({ open: false });

  useEffect(() => {
    if (turn.by === "address") root.current?.scrollIntoView({ block: "center" });
    else if (turn.by && !turn.open) root.current?.querySelector("button")?.focus();
  }, [turn]);

  return { root, isOpen: turn.open, setTurn, close: () => setTurn({ open: false, by: "reader" }) };
}

/**
 * A line with its value and "Ändern", which turns into a form in the same
 * place. The form is mounted when it opens, so it always starts from what is
 * saved. An address that ends in `#id` opens the row.
 */
export function EditRow({
  id,
  label,
  value,
  action,
  testId,
  children,
}: {
  id?: string;
  label: string;
  value: ReactNode;
  /** The word that opens the form, when it is not "Ändern". */
  action?: string;
  testId?: string;
  children: (close: () => void) => ReactNode;
}) {
  const t = useTranslations("kit");
  const { root, isOpen, setTurn, close } = useTurn<HTMLDivElement>();

  useEffect(() => {
    if (!id) return;
    const look = (address: string) => {
      if (new URL(address).hash === `#${id}`) setTurn({ open: true, by: "address" });
    };
    const onChange = (e: HashChangeEvent) => look(e.newURL);
    const first = setTimeout(() => look(window.location.href));
    window.addEventListener("hashchange", onChange);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", onChange);
    };
  }, [id, setTurn]);

  return (
    <div ref={root} id={id}>
      <dt>{label}</dt>
      {isOpen ? (
        <dd className={s.editing}>{children(close)}</dd>
      ) : (
        <>
          <dd>{value}</dd>
          <dd className="text-right">
            <button
              type="button"
              className={linkClass}
              data-testid={testId}
              onClick={() => setTurn({ open: true, by: "reader" })}
            >
              {action ?? t("edit")}
              <span className="sr-only">: {label}</span>
            </button>
          </dd>
        </>
      )}
    </div>
  );
}

export type Saved = { ok: true } | { ok: false; error: string };

/** Runs saves of the same record one after the other. */
export function useInTurn() {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  return function inTurn<T>(save: () => Promise<T>): Promise<T> {
    const mine = last.current.then(save);
    last.current = mine.catch(() => {});
    return mine;
  };
}

/** Runs a save: says that it worked and calls `done`, or keeps what went wrong. */
export function useSave(done: () => void) {
  const tErr = useTranslations("errors");
  const tToast = useTranslations("toast");
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(action: () => Promise<Saved>, said = tToast("saved")) {
    setError(null);
    start(async () => {
      const result = await action().catch((): Saved => ({ ok: false, error: "generic" }));
      if (!result.ok) {
        setError(tErr(errorKey(result.error)));
        return;
      }
      toast(said);
      done();
    });
  }

  return { save, pending, error, setError };
}

/** Fields with "Speichern" and "Abbrechen"; the first field takes the focus. */
export function EditForm({
  onSubmit,
  onCancel,
  pending,
  error,
  submit,
  testId,
  children,
}: {
  onSubmit: () => void;
  onCancel: () => void;
  pending: boolean;
  /** What went wrong, when no field can say it. */
  error?: string | null;
  /** The word on the button, when it is not "Speichern". */
  submit?: string;
  testId?: string;
  children: ReactNode;
}) {
  const t = useTranslations("kit");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current
      ?.querySelector<HTMLElement>("input, textarea, select, button")
      ?.focus({ preventScroll: true });
    form.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div
        role="presentation"
        className={s.form}
        onKeyDown={(e) => {
          const at = e.target as HTMLElement;
          // Not out of a longer text, and an open list of places closes first.
          if (e.key !== "Escape" || at.tagName === "TEXTAREA") return;
          if (at.getAttribute("aria-expanded") !== "true") onCancel();
        }}
      >
        {children}
        {error ? (
          <p role="alert" className="text-accent">
            {error}
          </p>
        ) : null}
        <div className={s.formEnd}>
          <Button type="submit" pending={pending} data-testid={testId}>
            {submit ?? t("save")}
          </Button>
          <button type="button" className={linkClass} onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </div>
    </form>
  );
}

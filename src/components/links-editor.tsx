"use client";

import { useTranslations } from "next-intl";
import { inputClass } from "@/components/kit/field";
import { linkClass } from "@/components/kit/text";
import { LINK_LABEL_MAX, MAX_LINKS, type LinkRow } from "@/lib/links";

const EMPTY_ROW: LinkRow = { label: "", url: "" };

/** Id of a link row's URL input, so a form can move focus to the first
 *  invalid link after a failed save. */
export function linkUrlInputId(idPrefix: string, row: number): string {
  return `${idPrefix}-link-url-${row}`;
}

/**
 * Editable list of a photographer's public links: each row is an optional
 * name ("Sport", "Hochzeit") plus the link itself. Built for photographers who
 * keep a separate website and Instagram per field — the single website +
 * single Instagram fields could not express that.
 *
 * The URL input is `type="text"` with `inputMode="url"` on purpose: a
 * `type="url"` field would have the browser itself reject "www.example.ch" and
 * "@handle", the two shapes people actually type. Normalisation happens in the
 * schema (src/lib/links.ts).
 *
 * `errors` is keyed by row index; `onChange` reports which row changed so the
 * parent can clear that row's error, or "all" when rows shifted (a removal),
 * after which the old indices no longer match.
 */
export function LinksEditor({
  rows,
  onChange,
  errors,
  idPrefix,
}: {
  rows: LinkRow[];
  onChange: (rows: LinkRow[], changed: number | "all") => void;
  errors: Record<number, string>;
  idPrefix: string;
}) {
  const t = useTranslations("onboarding");
  const visible = rows.length > 0 ? rows : [EMPTY_ROW];

  function update(index: number, patch: Partial<LinkRow>) {
    onChange(
      visible.map((row, i) => (i === index ? { ...row, ...patch } : row)),
      index
    );
  }

  function remove(index: number) {
    const next = visible.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : [EMPTY_ROW], "all");
  }

  const canAdd = visible.length < MAX_LINKS;

  return (
    <div>
      <p id={`${idPrefix}-links-hint`} className="max-w-prose text-[15px] leading-[22px] text-mute">
        {t("linksHint")}
      </p>

      <ul className="flex flex-col gap-6 pt-3 lg:gap-4" data-testid={`${idPrefix}-links`}>
        {visible.map((row, index) => {
          const error = errors[index];
          const errorId = `${idPrefix}-link-error-${index}`;
          const isEmpty = !row.label && !row.url;
          const showRemove = visible.length > 1 || !isEmpty;
          return (
            <li key={index}>
              <div className="flex flex-col gap-x-6 lg:flex-row">
                <input
                  id={`${idPrefix}-link-label-${index}`}
                  data-testid={`${idPrefix}-link-label-${index}`}
                  type="text"
                  value={row.label}
                  maxLength={LINK_LABEL_MAX}
                  onChange={(e) => update(index, { label: e.target.value })}
                  aria-label={`${t("linkLabel")} ${index + 1}`}
                  placeholder={t("linkLabelPlaceholder")}
                  className={`${inputClass} lg:max-w-[30%]`}
                  data-size="small"
                />
                <div className="flex min-w-0 flex-1 items-center">
                  <input
                    id={linkUrlInputId(idPrefix, index)}
                    data-testid={`${idPrefix}-link-url-${index}`}
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={row.url}
                    onChange={(e) => update(index, { url: e.target.value })}
                    aria-label={`${t("linkUrl")} ${index + 1}`}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : `${idPrefix}-links-hint`}
                    placeholder={t("linkUrlPlaceholder")}
                    className={`${inputClass} min-w-0 flex-1`}
                    data-size="small"
                  />
                  {showRemove ? (
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      aria-label={`${t("removeLink")} ${index + 1}`}
                      className="grid h-11 w-11 shrink-0 place-items-center text-mute hover:text-accent"
                    >
                      <span aria-hidden="true">✕</span>
                    </button>
                  ) : null}
                </div>
              </div>
              {error ? (
                <p id={errorId} role="alert" className="pt-2 text-[15px] leading-[22px] text-accent">
                  {error}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canAdd ? (
        <button
          type="button"
          data-testid={`${idPrefix}-add-link`}
          onClick={() => onChange([...visible, EMPTY_ROW], visible.length)}
          className={`${linkClass} mt-2`}
        >
          {t("addLink")}
        </button>
      ) : (
        <p className="pt-3 text-[15px] text-mute">{t("linksFull", { max: MAX_LINKS })}</p>
      )}
    </div>
  );
}

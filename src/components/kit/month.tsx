"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { buildMonthMatrix } from "@/lib/month-grid";
import { regionTag, zurichDayKey } from "@/lib/format";
import s from "./kit.module.css";

/** A month as "2027-01". */
export type MonthKey = string;

export function monthOf(isoDate: string): MonthKey {
  return isoDate.slice(0, 7);
}

export function shiftMonth(month: MonthKey, by: number): MonthKey {
  const [y, m] = month.split("-").map(Number);
  const at = y * 12 + (m - 1) + by;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
}

type DayState = "free" | "busy" | "past" | "picked";

/**
 * One month as a grid, Monday first. `picked` gets the red circle. With
 * `onDay` the days (from `firstDay` on) are buttons.
 */
export function MonthGrid({
  month,
  onMonth,
  firstMonth,
  lastMonth,
  busy,
  picked,
  firstDay,
  onDay,
  dayLabel,
  isPressed,
  testId,
}: {
  month: MonthKey;
  /** With it, "back" and "next" stand beside the name of the month. */
  onMonth?: (month: MonthKey) => void;
  firstMonth?: MonthKey;
  lastMonth?: MonthKey;
  /** Days (YYYY-MM-DD) that are taken. */
  busy?: ReadonlySet<string>;
  picked?: string | null;
  /** Earlier days are past: faint and never a button. */
  firstDay?: string;
  onDay?: (isoDate: string) => void;
  /** Spoken name of a day, e.g. "9. Januar, besetzt". Defaults to the date. */
  dayLabel?: (isoDate: string, dateText: string) => string;
  /** For days that toggle. */
  isPressed?: (isoDate: string) => boolean;
  testId?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("kit");
  const [year, monthNumber] = month.split("-").map(Number);
  const today = zurichDayKey(new Date().toISOString());
  const tag = regionTag(locale);

  const { title, weekdays, dateText } = useMemo(() => {
    const name = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" });
    const weekday = new Intl.DateTimeFormat(tag, { weekday: "short" });
    const date = new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric" });
    return {
      title: name.format(new Date(year, monthNumber - 1, 1)),
      // 1 January 2024 was a Monday.
      weekdays: Array.from({ length: 7 }, (_, i) =>
        weekday.format(new Date(2024, 0, 1 + i)).replace(".", "")
      ),
      dateText: (iso: string) => date.format(new Date(`${iso}T12:00:00`)),
    };
  }, [tag, year, monthNumber]);

  const days = buildMonthMatrix(year, monthNumber - 1, new Set(), today).flat();
  const canGo = (to: MonthKey) =>
    (!firstMonth || to >= firstMonth) && (!lastMonth || to <= lastMonth);

  return (
    <div className={s.month} role="group" aria-label={title} data-testid={testId}>
      <div className={s.monthHead}>
        {onMonth ? (
          <button
            type="button"
            className={s.link}
            disabled={!canGo(shiftMonth(month, -1))}
            onClick={() => onMonth(shiftMonth(month, -1))}
            data-testid={testId ? `${testId}-back` : undefined}
          >
            {t("monthBack")}
          </button>
        ) : null}
        <span className="first-letter:uppercase" aria-live="polite">
          {title}
        </span>
        {onMonth ? (
          <button
            type="button"
            className={s.link}
            disabled={!canGo(shiftMonth(month, 1))}
            onClick={() => onMonth(shiftMonth(month, 1))}
            data-testid={testId ? `${testId}-next` : undefined}
          >
            {t("monthNext")}
          </button>
        ) : null}
      </div>
      <div className={s.days}>
        {weekdays.map((w) => (
          <span key={w} aria-hidden="true" className={s.weekday}>
            {w}
          </span>
        ))}
        {days.map((day) => {
          const iso = day.dateISO;
          if (!day.inMonth) return <span key={iso} />;
          const past = firstDay !== undefined && iso < firstDay;
          const state: DayState =
            iso === picked ? "picked" : past ? "past" : busy?.has(iso) ? "busy" : "free";
          const number = Number(iso.slice(8));
          const spoken = dayLabel?.(iso, dateText(iso)) ?? dateText(iso);
          const props = {
            className: s.day,
            "data-state": state,
            "data-wide": number > 9 || undefined,
            "data-today": iso === today || undefined,
          };
          return onDay && !past ? (
            <button
              key={iso}
              type="button"
              data-testid={testId ? `${testId}-${iso}` : undefined}
              aria-pressed={isPressed?.(iso) ?? (picked === undefined ? undefined : iso === picked)}
              aria-label={spoken}
              onClick={() => onDay(iso)}
              {...props}
            >
              {number}
            </button>
          ) : (
            <time key={iso} dateTime={iso} {...props}>
              <span aria-hidden="true">{number}</span>
              <span className="sr-only">{spoken}</span>
            </time>
          );
        })}
      </div>
    </div>
  );
}

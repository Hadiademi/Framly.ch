import { zurichDayKey } from "@/lib/format";

/** "today", "yesterday", "week", or a month like "2026-10". */
export type Days = "today" | "yesterday" | "week" | `${number}-${number}`;

const DAY_MS = 86_400_000;

/**
 * Under which heading something that happened at `iso` stands in a list: the
 * last days one by one, the rest of the last week together, then by month.
 * Counted in Swiss calendar days.
 */
export function daysOf(iso: string, now: Date): Days {
  const day = zurichDayKey(iso);
  const age = Math.round(
    (Date.parse(zurichDayKey(now.toISOString())) - Date.parse(day)) / DAY_MS
  );
  if (age <= 0) return "today";
  if (age === 1) return "yesterday";
  if (age < 7) return "week";
  return day.slice(0, 7) as Days;
}

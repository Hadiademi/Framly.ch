import { formatClockTime, regionTag, zurichDayKey } from "@/lib/format";

/**
 * When something happened, for a sentence ("kam heute um 10:24", "seit
 * Montag", "am 21. Dezember"). The message picks its words by `day`:
 *
 *   {day, select, today {heute um {time}} yesterday {gestern} week {am {weekday}} other {am {date}}}
 */
export type WhenWords = {
  day: "today" | "yesterday" | "week" | "older";
  time: string;
  weekday: string;
  /** Without the year while it is the current one. */
  date: string;
};

export function whenWords(iso: string, now: Date, locale: string): WhenWords {
  const day = zurichDayKey(iso);
  const today = zurichDayKey(now.toISOString());
  const at = new Date(`${day}T00:00:00Z`);
  const daysAgo = Math.round((Date.parse(`${today}T00:00:00Z`) - at.getTime()) / 86_400_000);
  const words = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(regionTag(locale), { ...options, timeZone: "UTC" }).format(at);

  return {
    day: daysAgo <= 0 ? "today" : daysAgo === 1 ? "yesterday" : daysAgo < 7 ? "week" : "older",
    time: formatClockTime(iso),
    weekday: words({ weekday: "long" }),
    date: words({
      day: "numeric",
      month: "long",
      ...(day.slice(0, 4) === today.slice(0, 4) ? null : { year: "numeric" }),
    }),
  };
}

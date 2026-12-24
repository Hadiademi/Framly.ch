// Minimal, dependency-free iCalendar (.ics) builder for a booked shoot: from
// its hour for as long as it takes, or all day while the hour is open.
import { zurichInstant } from "@/lib/billing/zurich";

function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** `2026-08-14` -> `20260814` (date-only iCal value). */
function icsDate(isoDate: string): string {
  return isoDate.slice(0, 10).replace(/-/g, "");
}

/** An instant as `20260814T153000Z`. */
function icsInstant(at: Date): string {
  return at.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
}

export function buildShootIcs(opts: {
  uid: string;
  title: string;
  date: string; // YYYY-MM-DD
  /** Swiss time, "17:30"; null: the event takes the whole day. */
  startTime?: string | null;
  durationHours?: number;
  location?: string;
  description?: string;
  stamp: string; // ISO timestamp for DTSTAMP
}): string {
  const dtstamp =
    opts.stamp.replace(/[-:]/g, "").replace(/\.\d+/, "").replace(/Z?$/, "Z");
  const start = opts.startTime ? zurichInstant(opts.date, opts.startTime) : null;
  const end = start && new Date(start.getTime() + (opts.durationHours ?? 1) * 3_600_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Framly//Shoot//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${opts.uid}@rintakez`,
    `DTSTAMP:${dtstamp}`,
    start ? `DTSTART:${icsInstant(start)}` : `DTSTART;VALUE=DATE:${icsDate(opts.date)}`,
    end ? `DTEND:${icsInstant(end)}` : null,
    `SUMMARY:${escapeText(opts.title)}`,
    opts.location ? `LOCATION:${escapeText(opts.location)}` : null,
    opts.description ? `DESCRIPTION:${escapeText(opts.description)}` : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  // iCalendar requires CRLF line endings.
  return lines.join("\r\n") + "\r\n";
}

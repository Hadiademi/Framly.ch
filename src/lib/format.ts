/** Swiss number formatting: 3200 -> "3’200" */
function chf(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "’");
}

/** "CHF 3’200"; the space does not break, so the amount never wraps. */
export function formatCHF(n: number): string {
  return `CHF\u00a0${chf(n)}`;
}

/** Swiss-grouped number only, no currency prefix — for composing with an
 * i18n string that already supplies its own "CHF"/"ab CHF"/"dès CHF" copy. */
export function formatChfAmount(n: number): string {
  return chf(n);
}

export function formatCHFRange(min: number, max: number): string {
  return `CHF\u00a0${chf(min)} – ${chf(max)}`;
}

/** Budget for display; a client who left it open ("Noch unklar") has null/null. */
export function formatBudget(
  min: number | null,
  max: number | null,
  openLabel: string
): string {
  return min === null || max === null ? openLabel : formatCHFRange(min, max);
}

/** BCP 47 tag for dates and numbers of a page: "de" -> "de-CH", "en" -> "en-GB". */
export function regionTag(locale: string): string {
  return locale === "en" ? "en-GB" : `${locale}-CH`;
}

/** "2027-06-19" -> "19. Juni 2027", "19 juin 2027", "19 June 2027". */
export function formatLongDate(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(regionTag(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

/** "2026-08-14" -> "14.08.2026" */
export function formatSwissDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}.${m}.${y}`;
}

// Times and day boundaries are computed in Swiss time, identically on the
// server (Vercel runs in UTC) and in the browser; reading the runtime's own
// zone made server-rendered times 1-2 h off and disagree with the client.
const ZURICH_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Zurich",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function zurichParts(at: string | Date) {
  const p = Object.fromEntries(
    ZURICH_PARTS.formatToParts(new Date(at)).map((part) => [part.type, part.value])
  );
  return { y: p.year, m: p.month, d: p.day, h: p.hour === "24" ? "00" : p.hour, min: p.minute };
}

/** "HH:MM" in Swiss time. */
export function formatClockTime(iso: string): string {
  const z = zurichParts(iso);
  return `${z.h}:${z.min}`;
}

/** Swiss calendar day ("YYYY-MM-DD") of an instant, for day separators. */
export function zurichDayKey(iso: string): string {
  const z = zurichParts(iso);
  return `${z.y}-${z.m}-${z.d}`;
}

/**
 * Compact, locale-neutral timestamp for message/conversation lists, in
 * Swiss time: same day -> "HH:MM", this year -> "dd.MM.", older -> "dd.MM.yy".
 */
export function formatMessageTime(iso: string, now: Date = new Date()): string {
  const z = zurichParts(iso);
  const n = zurichParts(now);
  if (z.y === n.y && z.m === n.m && z.d === n.d) return `${z.h}:${z.min}`;
  const dm = `${z.d}.${z.m}.`;
  return z.y === n.y ? dm : `${dm}${z.y.slice(2)}`;
}

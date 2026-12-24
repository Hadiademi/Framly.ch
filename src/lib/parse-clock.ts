/**
 * A time the way people write it ("9", "9.30", "17h30", "1930", "19 Uhr",
 * "5 pm") as "09:30". Null when it is none.
 */
export function parseClock(text: string): string | null {
  const written = text.trim().toLowerCase().replace(/\s*uhr$/, "");
  const [, clock, half] = /^(.*?)\s*(?:([ap])\.?m\.?)?$/.exec(written) ?? [];
  const parts =
    /^(\d{1,2})(?:\s*[:.,h]\s*(\d{2})?)?$/.exec(clock ?? "") ??
    /^(\d{1,2})(\d{2})$/.exec(clock ?? "");
  if (!parts) return null;
  let hour = Number(parts[1]);
  const minute = Number(parts[2] ?? 0);
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "p" ? 12 : 0);
  }
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

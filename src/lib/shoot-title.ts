const MAX_TITLE = 120;

/** The typed title, or the generated one when the poster left it empty. */
export function resolveShootTitle(title: string | undefined, auto: string): string {
  const typed = title?.trim();
  if (typed) return typed;
  return auto.trim().slice(0, MAX_TITLE).trim();
}

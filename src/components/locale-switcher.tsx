"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { setPreferredLocale } from "@/lib/actions/settings";

const PERSIST_TIMEOUT_MS = 1500;

/**
 * Switches this page to another language. `persist` (signed-in surfaces): the
 * choice also becomes the account's language for emails and notifications
 * (profiles.locale).
 */
export function useLocaleChange(persist: boolean) {
  const locale = useLocale();
  const pathname = usePathname();
  const [switching, setSwitching] = useState(false);

  // Hard navigation (full reload) rather than a soft router push: switching the
  // [locale] segment would otherwise re-render the root layout on the client,
  // and React 19 errors on the inline theme <script> there.
  async function changeLocale(next: string) {
    if (next === locale || switching) return;
    setSwitching(true);
    if (persist) {
      // Best-effort and bounded: saving the preference must never block or
      // stall the switch (server actions queue behind any in-flight one).
      await Promise.race([
        setPreferredLocale(next).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, PERSIST_TIMEOUT_MS)),
      ]);
    }
    window.location.assign(`/${next}${pathname === "/" ? "" : pathname}`);
  }

  return { locale, switching, changeLocale };
}

/** `plain`: no box, in the colour of the text around it (the landing page). */
export function LocaleSwitcher({
  persist = false,
  plain = false,
}: {
  persist?: boolean;
  plain?: boolean;
}) {
  const t = useTranslations("common");
  const { locale, switching, changeLocale } = useLocaleChange(persist);

  return (
    <div className="relative inline-flex items-center">
      <select
        value={locale}
        onChange={(e) => changeLocale(e.target.value)}
        disabled={switching}
        aria-label={t("languageAria")}
        data-testid="locale-switcher"
        className={
          plain
            ? "h-11 cursor-pointer appearance-none bg-transparent pr-4 text-inherit [&>option]:bg-paper [&>option]:text-ink"
            : "label press cursor-pointer appearance-none border border-line bg-paper py-1.5 pl-2.5 pr-7 text-ink transition-colors hover:border-ink focus:border-ink focus:outline-none"
        }
      >
        {routing.locales.map((l) => (
          <option key={l} value={l}>
            {l.toUpperCase()}
          </option>
        ))}
      </select>
      <svg
        width={plain ? 14 : 12}
        height={plain ? 14 : 12}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
        className={`pointer-events-none absolute ${plain ? "right-0" : "right-2 text-mute"}`}
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </div>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { useLocaleChange } from "@/components/locale-switcher";
import { routing } from "@/i18n/routing";

const NAMES: Record<(typeof routing.locales)[number], string> = {
  de: "Deutsch",
  fr: "Français",
  en: "English",
};

/** The three languages as plain links; real URLs, so they also open in a new tab. */
export function LocaleLinks({ persist, className }: { persist: boolean; className: string }) {
  const t = useTranslations("common");
  const { locale, changeLocale } = useLocaleChange(persist);
  return (
    <div role="group" aria-label={t("languageAria")} className={className}>
      {routing.locales.map((l) => (
        // A full page load on purpose, see useLocaleChange.
        <a
          key={l}
          href={`/${l}`}
          hrefLang={l}
          lang={l}
          aria-current={l === locale ? "true" : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            void changeLocale(l);
          }}
        >
          {NAMES[l]}
        </a>
      ))}
    </div>
  );
}

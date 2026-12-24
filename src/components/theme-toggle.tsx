"use client";

import { useTranslations } from "next-intl";
import { setTheme, useTheme } from "@/lib/use-theme";
import s from "./shell.module.css";

/** Light or dark, for everyone on every page: half a disc, half the light. */
export function ThemeToggle() {
  const t = useTranslations("theme");
  const theme = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={t("toggle")}
      data-testid="theme-toggle"
      className={s.symbol}
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
      </svg>
    </button>
  );
}

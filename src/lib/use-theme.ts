"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

function currentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * The theme on <html>. The server renders "light" and ThemeScript may switch
 * to dark before the first paint; React picks that up right after hydration.
 */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, () => "light" as const);
}

export function setTheme(next: Theme): void {
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Blocked storage: the choice holds for this page only.
  }
}

/**
 * What ThemeScript does before the first paint, for the pages where it never
 * runs: Next renders an unknown address (404) in the browser only.
 */
export function restoreTheme(): void {
  let theme: string | null = null;
  try {
    theme = localStorage.getItem("theme");
  } catch {
    // Blocked storage: the system decides.
  }
  theme ??= window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);
}

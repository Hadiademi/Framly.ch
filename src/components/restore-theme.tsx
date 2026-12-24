"use client";

import { useLayoutEffect } from "react";
import { restoreTheme } from "@/lib/use-theme";

/** Light or dark for a page that ThemeScript could not reach (404). */
export function RestoreTheme() {
  useLayoutEffect(restoreTheme, []);
  return null;
}

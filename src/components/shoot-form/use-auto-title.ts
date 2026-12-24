"use client";

import { useWatch, type Control } from "react-hook-form";
import { useLocale, useTranslations } from "next-intl";
import { autoShootTitle } from "@/lib/shoot-title";
import type { CreateShootInput } from "@/lib/validation/shoot";

/** The title the server gives this shoot if its field stays empty. */
export function useAutoTitle(control: Control<CreateShootInput>): string {
  const t = useTranslations();
  const locale = useLocale();
  const [type, city] = useWatch({ control, name: ["type", "locationCity"] });
  return type && city ? autoShootTitle(t, locale, type, city) : "";
}

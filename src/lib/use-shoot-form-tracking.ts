"use client";

import { useCallback } from "react";
import { useLocale } from "next-intl";
import { trackShootFormEvent } from "@/lib/actions/shoot-form-tracking";
import type { ShootFormEvent } from "@/lib/shoot-form-events";

const VISIT_KEY = "rintakez:shoot-form-visit";
const SENT_KEY = "rintakez:shoot-form-sent";

/**
 * Returns a function that reports an order-form event, at most once per event
 * per browser-session visit. Swallows every error.
 */
export function useShootFormTracking(): (event: ShootFormEvent) => void {
  const locale = useLocale();
  return useCallback(
    (event: ShootFormEvent) => {
      try {
        let visitId = sessionStorage.getItem(VISIT_KEY);
        if (!visitId) {
          visitId = crypto.randomUUID();
          sessionStorage.setItem(VISIT_KEY, visitId);
        }
        let sent: string[] = [];
        try {
          const raw = JSON.parse(sessionStorage.getItem(SENT_KEY) ?? "[]");
          if (Array.isArray(raw)) sent = raw.filter((x) => typeof x === "string");
        } catch {
          sent = [];
        }
        if (sent.includes(event)) return;
        sessionStorage.setItem(SENT_KEY, JSON.stringify([...sent, event]));
        void trackShootFormEvent({ visitId, event, locale }).catch(() => {});
      } catch {
        // tracking is best effort
      }
    },
    [locale]
  );
}

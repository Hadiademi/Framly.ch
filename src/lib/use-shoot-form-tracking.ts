"use client";

import { useCallback } from "react";
import { useLocale } from "next-intl";
import { trackShootFormEvent } from "@/lib/actions/shoot-form-tracking";
import { claimShootFormEvent, type ShootFormEvent } from "@/lib/shoot-form-events";

/**
 * Returns a function that reports an order-form event, at most once per event
 * per visit (claimShootFormEvent: a browser-tab session, ended by a published
 * order). Swallows every error.
 */
export function useShootFormTracking(): (event: ShootFormEvent) => void {
  const locale = useLocale();
  return useCallback(
    (event: ShootFormEvent) => {
      try {
        const visitId = claimShootFormEvent(sessionStorage, event, () => crypto.randomUUID());
        if (!visitId) return;
        void trackShootFormEvent({ visitId, event, locale }).catch(() => {});
      } catch {
        // tracking is best effort
      }
    },
    [locale]
  );
}

"use client";

import { useCallback } from "react";
import { useLocale } from "next-intl";
import { trackShootFormEvent } from "@/lib/actions/shoot-form-tracking";
import {
  claimShootFormEvent,
  endShootFormVisit,
  shootFormVisit,
  type ShootFormStep,
} from "@/lib/shoot-form-events";

/**
 * Returns a function that reports an order-form event, at most once per event
 * per visit (claimShootFormEvent: a browser-tab session, ended by a published
 * order). Swallows every error.
 */
export function useShootFormTracking(): (event: ShootFormStep) => void {
  const locale = useLocale();
  return useCallback(
    (event: ShootFormStep) => {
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

/** For createShootAction, which counts the order as published. */
export function currentShootFormVisit(): string | undefined {
  try {
    return shootFormVisit(sessionStorage) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Once the order is saved. */
export function finishShootFormVisit(): void {
  try {
    endShootFormVisit(sessionStorage);
  } catch {
    // tracking is best effort
  }
}

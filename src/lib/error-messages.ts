const KNOWN = new Set([
  "invalid_input",
  "unauthorized",
  "forbidden",
  "already_bid",
  "already_reviewed",
  "not_found",
  "limit_reached",
  "photos_full",
  "quota_reached",
  "invalid_file",
  "invalid_credentials",
  "email_not_confirmed",
  "email_taken",
  "comp_conflicts_stripe",
  "not_photographer",
  "not_comp",
  // P3 — Stripe checkout/portal/webhook errors (subs-P3-brief). i18n copy for
  // the user-facing ones (comp_active/already_subscribed/etc.) lands in P4
  // with the pricing page; registering them here now just keeps
  // errorKey() from silently collapsing them to "generic" once P4 wires up
  // the UI that surfaces them.
  "stripe_not_configured",
  "comp_active",
  "already_subscribed",
  "price_unavailable",
  "no_customer",
  "billing_cancel_failed",
  // Distinguishable marketplace refusals (accept_bid raises + bid pre-check).
  "shoot_closed",
  "bid_not_acceptable",
  "photographer_suspended",
  "discipline_mismatch",
  "photographer_unavailable",
  "photographer_already_booked",
  // Booking cancellation rules (20261013130000) and account deletion.
  "booking_past",
  "dispute_open",
  "storage_cleanup_failed",
  // Admin moderation: a booked or disputed shoot can only be suspended.
  "shoot_not_deletable",
  // Order form without an account: wrong/expired email code, and publishing
  // before the first password is set.
  "invalid_code",
  "needs_password",
]);

/** Map an action error string to a stable i18n key under the `errors` namespace.
 *  Unknown/raw DB strings collapse to `generic` so internals never leak. */
export function errorKey(error: string): string {
  return KNOWN.has(error) ? error : "generic";
}

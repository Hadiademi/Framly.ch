/**
 * Fired on `window` when the current user's notifications are marked read from
 * somewhere other than the bell: the `/notifications` page (all of them) or an
 * opened conversation (those about it). The bell lives in the persistent app
 * layout and keeps its own count; `detail` is what is left unread.
 */
export const NOTIFICATIONS_READ_EVENT = "notifications:read";

export function announceNotificationsRead(left: number) {
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_READ_EVENT, { detail: left }));
}

import type { NotificationItem } from "@/lib/actions/notifications";

/**
 * Destination path for a notification, shared by the bell's toast and the
 * list of notifications so both stay consistent.
 *
 * New message → the conversation (or the inbox if it can't be resolved).
 * Review / verification outcomes → that part of the photographer's profile.
 * Declined offer → their bids.
 * Everything else is about a shoot → that shoot (offers, the won moment,
 * edits, cancellations, disputes, expiry); my-bids if the shoot is gone.
 */
export function hrefFor(item: NotificationItem): string {
  if (item.type === "message_received")
    return item.conversationId
      ? `/messages/${item.conversationId}`
      : "/messages";
  if (item.type === "review_received") return "/profile#reviews";
  if (item.type === "verification_approved" || item.type === "verification_rejected")
    return "/profile#profile.profile-verification";
  if (item.type !== "bid_declined" && item.shootId)
    return `/shoots/${item.shootId}`;
  return "/my-bids";
}

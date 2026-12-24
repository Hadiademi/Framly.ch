/** Minimal row shape needed to decide "unread": a subset of the columns
 *  selected by both getConversations and getUnreadConversationCount
 *  (src/lib/actions/messages.ts). */
export type UnreadCheckRow = {
  client_id: string;
  photographer_id: string;
  last_message_at: string;
  /** Null while nobody has written yet. */
  last_sender_id: string | null;
  client_last_read_at: string | null;
  photographer_last_read_at: string | null;
};

/** When `userId` last read the conversation, whichever side they are on. */
export function myLastReadAt(
  c: Pick<UnreadCheckRow, "client_id" | "client_last_read_at" | "photographer_last_read_at">,
  userId: string
): string | null {
  return c.client_id === userId ? c.client_last_read_at : c.photographer_last_read_at;
}

/**
 * Whether a conversation counts as unread for `userId`. The inbox and the
 * badge in the nav share this ONE definition, so they can never disagree.
 * (Not exported from messages.ts, a "use server" file that may only export
 * async functions.)
 *
 * Unread iff the other side wrote after my own read marker, or I never opened
 * it. What I wrote last myself is never unread: the marker only moves when a
 * thread is opened or a message comes in, not when I send. A conversation
 * nobody has written in yet has nothing to read either.
 */
export function isConversationUnread(c: UnreadCheckRow, userId: string): boolean {
  if (c.last_sender_id === null || c.last_sender_id === userId) return false;
  const readAt = myLastReadAt(c, userId);
  return !readAt || c.last_message_at > readAt;
}

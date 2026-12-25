"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { listen } from "@/lib/supabase/live";

/**
 * Invisible, app-wide realtime listener that keeps the inbox list and the
 * unread badge (desktop nav + MobileTabBar) live. Mounted once in AppNav.
 *
 * The open thread already subscribes to its own messages (message-thread.tsx);
 * this component only reacts to messages from OTHER conversations by asking
 * the server tree to re-render, which recomputes `messagesUnread` in AppNav
 * and the conversation list in the messages layout. A refresh for the
 * currently-open thread is skipped: it self-updates via its own channel and a
 * full-tree refresh there is redundant and visually disruptive.
 */
export function MessagesLive({ userId }: { userId: string }) {
  const router = useRouter();
  const pathname = usePathname();

  // The conversation id of the open thread (path is locale-prefixed, e.g.
  // /de/messages/<id>), mirrored into a ref so the realtime callback reads a
  // fresh value without re-subscribing on every navigation.
  const openConversationId = pathname.match(/\/messages\/([^/?#]+)/)?.[1] ?? null;
  const openConversationRef = useRef(openConversationId);
  useEffect(() => {
    openConversationRef.current = openConversationId;
  }, [openConversationId]);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    function onInsert(payload: { new: Record<string, unknown> }) {
      const row = payload.new as {
        sender_id: string;
        conversation_id: string;
      };
      // Ignore my own echo — the sender's own UI already updated optimistically.
      if (row.sender_id === userId) return;
      // Skip messages for the currently-open thread: it self-updates via its
      // own channel, so a full-tree refresh here is redundant and disruptive.
      // Other conversations still refresh (inbox list + unread badge liveness).
      if (row.conversation_id === openConversationRef.current) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      // Coalesce bursts of incoming messages into a single refresh.
      debounceTimer = setTimeout(() => {
        router.refresh();
      }, 400);
    }

    // RLS on `messages` only delivers rows from conversations this user
    // participates in, so no per-conversation filter is needed.
    const stop = listen(`messages-live:${userId}`, (channel) =>
      channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        onInsert
      )
    );

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      stop();
    };
  }, [userId, router]);

  return null;
}

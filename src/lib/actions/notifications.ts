"use server";

import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";

export type NotificationItem = {
  id: string;
  /** The database enum: a new kind there must get a label and a link. */
  type: Database["public"]["Enums"]["notification_type"];
  shootId: string | null;
  conversationId: string | null;
  title: string | null;
  readAt: string | null;
  createdAt: string;
};

/** With what the list says about it: "Nora Keller bietet CHF 1’150". */
export type NotificationEntry = NotificationItem & {
  /** Who did it, when it was the other side. */
  name: string | null;
  amountChf: number | null;
  city: string | null;
  /** Both null while the client leaves the budget open. */
  budgetMinChf: number | null;
  budgetMaxChf: number | null;
};

/** How many notifications the current user has not seen, for the bell. */
export async function getUnreadNotificationCount(): Promise<number> {
  const user = await getSessionUser();
  if (!user) return 0;
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null)
    .eq("user_id", user.id);
  return count ?? 0;
}

/**
 * A page of the current user's notifications, newest first. Returns `hasMore`
 * so the client can offer a "load more" without a separate count query. What
 * the caller may no longer see stays null; of a shoot given to someone else
 * they still read the title.
 */
export async function getNotificationsPage({
  offset,
  limit = 30,
}: {
  offset: number;
  limit?: number;
}): Promise<{ items: NotificationEntry[]; hasMore: boolean }> {
  const user = await getSessionUser();
  if (!user) return { items: [], hasMore: false };

  const supabase = await createClient();

  // Fetch one extra row to detect a further page without a count query.
  const { data: rows } = await supabase
    .from("notifications")
    .select("id, type, shoot_id, bid_id, read_at, created_at")
    .order("created_at", { ascending: false })
    // Several can be created in one go; without this they change pages.
    .order("id")
    .range(offset, offset + limit);

  const all = rows ?? [];
  const list = all.slice(0, limit);
  const ids = (values: (string | null)[]) => [
    ...new Set(values.filter((v): v is string => !!v)),
  ];

  const [{ data: shoots }, { data: bids }, { data: conversations }] = await Promise.all([
    supabase
      .from("shoots")
      .select("id, title, client_id, location_city, budget_min_chf, budget_max_chf")
      .in("id", ids(list.map((r) => r.shoot_id))),
    supabase
      .from("bids")
      .select("id, photographer_id, amount_chf")
      .in("id", ids(list.map((r) => r.bid_id))),
    supabase
      .from("conversations")
      .select("id, shoot_id, client_id, photographer_id")
      .in(
        "shoot_id",
        ids(list.filter((r) => r.type === "message_received").map((r) => r.shoot_id))
      ),
  ]);
  const shootBy = new Map((shoots ?? []).map((s) => [s.id, s]));
  // A shoot given to someone else is no longer readable; which one it was still is.
  const { data: given } = list.some((r) => r.bid_id && r.shoot_id && !shootBy.has(r.shoot_id))
    ? await supabase.rpc("my_offered_shoots")
    : { data: null };
  const givenBy = new Map((given ?? []).map((g) => [g.id, g]));
  const bidBy = new Map((bids ?? []).map((b) => [b.id, b]));
  const conversationBy = new Map((conversations ?? []).map((c) => [c.shoot_id, c]));

  /** The other side: who wrote, who made the offer, or whose shoot it is. */
  function otherId(r: (typeof list)[number]): string | null {
    const conversation =
      r.type === "message_received" && r.shoot_id ? conversationBy.get(r.shoot_id) : null;
    const candidates = conversation
      ? [conversation.photographer_id, conversation.client_id]
      : [
          r.bid_id ? bidBy.get(r.bid_id)?.photographer_id : null,
          r.shoot_id ? shootBy.get(r.shoot_id)?.client_id : null,
        ];
    return candidates.find((id) => id && id !== user!.id) ?? null;
  }

  const { data: people } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", ids(list.map(otherId)));
  const nameBy = new Map((people ?? []).map((p) => [p.id, p.display_name]));

  const items = list.map((r): NotificationEntry => {
    const shoot = r.shoot_id ? shootBy.get(r.shoot_id) : undefined;
    return {
      id: r.id,
      type: r.type,
      shootId: r.shoot_id,
      conversationId:
        (r.type === "message_received" && r.shoot_id && conversationBy.get(r.shoot_id)?.id) ||
        null,
      title: shoot?.title ?? (r.shoot_id && givenBy.get(r.shoot_id)?.title) ?? null,
      readAt: r.read_at,
      createdAt: r.created_at,
      name: nameBy.get(otherId(r) ?? "") || null,
      amountChf: (r.bid_id && bidBy.get(r.bid_id)?.amount_chf) || null,
      city: shoot?.location_city ?? null,
      budgetMinChf: shoot?.budget_min_chf ?? null,
      budgetMaxChf: shoot?.budget_max_chf ?? null,
    };
  });

  return { items, hasMore: all.length > limit };
}

/** Mark all of the current user's unread notifications as read. */
export async function markNotificationsRead(): Promise<{ ok: boolean }> {
  const user = await getSessionUser();
  if (!user) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null)
    .eq("user_id", user.id);
  if (error) return { ok: false };

  return { ok: true };
}

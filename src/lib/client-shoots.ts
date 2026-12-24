import "server-only";
import { getConversations } from "@/lib/actions/messages";
import { zurichDateString } from "@/lib/billing/zurich";
import { locate } from "@/lib/locate";
import { getShootCoverUrls } from "@/lib/shoot-cover";
import { getPublicShootCoverUrlsCached } from "@/lib/shoot-cover-cached";
import { shootStage } from "@/lib/shoot-stage";
import { createClient } from "@/lib/supabase/server";

/**
 * A client's shoots, newest first, each with what a list says about it: where
 * it stands, its picture, the offers waiting, who is booked, what is new.
 */
export async function getClientShoots(clientId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shoots")
    .select(
      "id,title,type,discipline,status,is_suspended,location_city,canton,shoot_date,start_time,duration_hours,budget_min_chf,budget_max_chf,created_at"
    )
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  const shoots = data ?? [];
  if (shoots.length === 0) return [];

  const ids = shoots.map((s) => s.id);
  const booked = shoots.some((s) => s.status === "assigned" || s.status === "completed");
  const [{ data: bids }, { data: invitations }, { data: reviews }, conversations, covers] =
    await Promise.all([
      supabase
        .from("bids")
        .select(
          "shoot_id, status, photographer:profiles!bids_photographer_id_fkey(display_name, city, canton)"
        )
        .in("shoot_id", ids)
        .in("status", ["pending", "accepted"]),
      supabase.from("shoot_invitations").select("shoot_id").in("shoot_id", ids),
      supabase.from("reviews").select("shoot_id, rating").in("shoot_id", ids),
      booked ? getConversations() : [],
      getPublicShootCoverUrlsCached(ids),
    ]);
  // The public ones are those of open shoots; the others only their owner sees.
  const own = await getShootCoverUrls(
    supabase,
    ids.filter((id) => !covers.has(id))
  );

  const today = zurichDateString(new Date());
  return shoots.map((shoot) => {
    const theirs = (bids ?? []).filter((b) => b.shoot_id === shoot.id);
    const offers = theirs.filter((b) => b.status === "pending").length;
    const person = theirs.find((b) => b.status === "accepted")?.photographer ?? null;
    const conversation = conversations.find((c) => c.shootId === shoot.id);
    const rating = reviews?.find((r) => r.shoot_id === shoot.id)?.rating ?? null;
    return {
      ...shoot,
      stage: shootStage({ ...shoot, offers, reviewed: rating !== null }, today),
      location: locate(shoot.location_city, shoot.canton),
      cover: covers.get(shoot.id) ?? own.get(shoot.id) ?? null,
      /** Offers still waiting for an answer. */
      offers,
      invited: (invitations ?? []).filter((i) => i.shoot_id === shoot.id).length,
      /** Who was booked; null as well when their account is gone. */
      booked: person && {
        name: person.display_name,
        place: locate(person.city, person.canton).place,
      },
      conversation: conversation
        ? { id: conversation.id, unread: conversation.unreadCount }
        : null,
      rating,
    };
  });
}

export type ClientShoot = Awaited<ReturnType<typeof getClientShoots>>[number];

import "server-only";
import { getConversations } from "@/lib/actions/messages";
import { zurichDateString } from "@/lib/billing/zurich";
import { locate } from "@/lib/locate";
import { signCovers } from "@/lib/shoot-cover";
import { shootStage } from "@/lib/shoot-stage";
import { createClient } from "@/lib/supabase/server";

/**
 * A client's shoots, newest first, each with what a list says about it: where
 * it stands, its picture, the offers waiting, who is booked, what is new.
 */
export async function getClientShoots(clientId: string) {
  const supabase = await createClient();
  const [{ data }, conversations] = await Promise.all([
    supabase
      .from("shoots")
      .select(
        `id,title,type,discipline,status,is_suspended,location_city,canton,shoot_date,start_time,duration_hours,budget_min_chf,budget_max_chf,created_at,
        bids!bids_shoot_id_fkey(status,photographer:profiles!bids_photographer_id_fkey(display_name,city,canton)),
        invitations:shoot_invitations(shoot_id),
        review:reviews(rating),
        images:shoot_images(shoot_id,storage_path,sort_order,created_at)`
      )
      .eq("client_id", clientId)
      .in("bids.status", ["pending", "accepted"])
      .order("created_at", { ascending: false }),
    getConversations(),
  ]);
  const shoots = data ?? [];
  const covers = await signCovers(
    supabase,
    shoots.flatMap((s) => s.images),
    clientId
  );

  const today = zurichDateString(new Date());
  return shoots.map(({ bids, invitations, review, images, ...shoot }) => {
    const offers = bids.filter((b) => b.status === "pending").length;
    const person = bids.find((b) => b.status === "accepted")?.photographer ?? null;
    const conversation = conversations.find((c) => c.shootId === shoot.id);
    const rating = review?.rating ?? null;
    return {
      ...shoot,
      stage: shootStage({ ...shoot, offers, reviewed: rating !== null }, today),
      location: locate(shoot.location_city, shoot.canton),
      cover: images.length > 0 ? (covers.get(shoot.id) ?? null) : null,
      /** Offers still waiting for an answer. */
      offers,
      invited: invitations.length,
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

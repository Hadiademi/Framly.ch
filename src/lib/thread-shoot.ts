import "server-only";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getShootCoverUrls } from "@/lib/shoot-cover";
import { locate } from "@/lib/locate";
import type { Place } from "@/lib/swiss-places";
import type { Enums } from "@/lib/supabase/database.types";

export type ThreadShoot = {
  city: string;
  shoot_date: string;
  start_time: string | null;
  status: Enums<"shoot_status">;
  /** What was agreed on; null once the booking is undone. */
  amountChf: number | null;
  coverUrl: string | null;
  place: Place | null;
};

/**
 * What the conversation is about, for the head of the thread. Null when the
 * caller may no longer see the shoot (suspended, or reopened for others).
 */
export async function getThreadShoot(conversationId: string): Promise<ThreadShoot | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("conversations")
    .select(
      "shoots(id, location_city, canton, shoot_date, start_time, status, bids!shoots_accepted_bid_fk(amount_chf))"
    )
    .eq("id", conversationId)
    .maybeSingle();
  const shoot = data?.shoots;
  if (!shoot) return null;
  const viewer = await getSessionUser();
  const covers = await getShootCoverUrls(supabase, [shoot.id], viewer?.id);
  return {
    city: shoot.location_city,
    shoot_date: shoot.shoot_date,
    start_time: shoot.start_time,
    status: shoot.status,
    amountChf: shoot.bids?.amount_chf ?? null,
    coverUrl: covers.get(shoot.id) ?? null,
    place: locate(shoot.location_city, shoot.canton).place,
  };
}

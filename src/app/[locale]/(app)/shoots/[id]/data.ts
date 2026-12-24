import "server-only";
import { adminPageClient } from "@/lib/admin/guard";
import { avatarSrc } from "@/lib/avatar-url";
import { zurichDateString } from "@/lib/billing/zurich";
import { zurichDayKey } from "@/lib/format";
import { locate } from "@/lib/locate";
import { getShootRefs } from "@/lib/shoot-refs";
import { createClient } from "@/lib/supabase/server";

/**
 * A shoot with everything around it that every view of its page needs. What
 * the reader may not see is not there: rows, photos and the conversation come
 * through their own session (RLS). Null when the shoot is not visible to them.
 */
export async function loadShoot(id: string) {
  return readShoot(await createClient(), id);
}

/**
 * The same for the admin who decides about it: a suspended shoot is hidden
 * from their own session too. adminPageClient() proves first who is asking.
 */
export async function loadShootAsAdmin(id: string) {
  const supabase = await adminPageClient();
  return supabase && readShoot(supabase, id);
}

async function readShoot(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data: shoot } = await supabase.from("shoots").select("*").eq("id", id).maybeSingle();
  if (!shoot) return null;

  const booked = shoot.status === "assigned" || shoot.status === "completed";
  const [refs, { data: client }, { data: conversation }, { data: dispute }, { data: review }] =
    await Promise.all([
      getShootRefs(supabase, id, shoot.status === "open" && !shoot.is_suspended),
      supabase
        .from("profiles")
        .select("display_name, avatar_url, created_at")
        .eq("id", shoot.client_id)
        .maybeSingle(),
      supabase.from("conversations").select("id").eq("shoot_id", id).maybeSingle(),
      booked
        ? supabase
            .from("disputes")
            .select("status")
            .eq("shoot_id", id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : { data: null },
      shoot.status === "completed"
        ? supabase.from("reviews").select("rating, comment, reply").eq("shoot_id", id).maybeSingle()
        : { data: null },
    ]);

  const today = zurichDateString(new Date());
  return {
    ...shoot,
    refs,
    client: client && {
      name: client.display_name,
      portrait: avatarSrc(supabase, client.avatar_url),
      since: Number(zurichDayKey(client.created_at).slice(0, 4)),
    },
    conversationId: conversation?.id ?? null,
    disputeStatus: dispute?.status ?? null,
    review,
    location: locate(shoot.location_city, shoot.canton),
    /** Swiss calendar day, to compare with `shoot_date`. */
    today,
    /** Takes offers: an open shoot whose day has not passed (the same rule as RLS). */
    takesOffers: shoot.status === "open" && !shoot.is_suspended && shoot.shoot_date >= today,
  };
}

export type ShootDetail = NonNullable<Awaited<ReturnType<typeof loadShoot>>>;

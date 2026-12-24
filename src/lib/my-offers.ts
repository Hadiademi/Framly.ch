import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { getConversations } from "@/lib/actions/messages";
import { offerStage, type OfferStage } from "@/lib/offer-stage";
import { getShootCoverUrls } from "@/lib/shoot-cover";
import { getPublicShootCoverUrlsCached } from "@/lib/shoot-cover-cached";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Enums = Database["public"]["Enums"];

type OfferedShoot = {
  id: string;
  title: string;
  location_city: string;
  canton: Enums["canton"];
  shoot_date: string;
  start_time: string | null;
  status: Enums["shoot_status"];
  budget_min_chf: number | null;
  budget_max_chf: number | null;
};

export type MyOffer = {
  id: string;
  shoot_id: string;
  amount_chf: number;
  status: Enums["bid_status"];
  created_at: string;
  stage: OfferStage;
  /** Null when the shoot went to someone else: its page is no longer theirs to open. */
  shoot: OfferedShoot | null;
  /** What the offer was for, whoever got the shoot. Null once Framly took it down. */
  about: Pick<
    OfferedShoot,
    "title" | "location_city" | "canton" | "shoot_date" | "start_time"
  > | null;
};

/** Every offer the photographer has sent, newest first. */
export async function getMyOffers(
  supabase: Supabase,
  photographerId: string,
  today: string
): Promise<MyOffer[]> {
  const { data } = await supabase
    .from("bids")
    .select(
      "id,shoot_id,amount_chf,status,created_at,shoot:shoots!bids_shoot_id_fkey(id,title,location_city,canton,shoot_date,start_time,status,budget_min_chf,budget_max_chf)"
    )
    .eq("photographer_id", photographerId)
    .order("created_at", { ascending: false });

  const offers = data ?? [];
  const { data: given } = offers.some((o) => !o.shoot)
    ? await supabase.rpc("my_offered_shoots")
    : { data: null };
  const givenBy = new Map((given ?? []).map((g) => [g.id, g]));

  return offers.map((o) => ({
    ...o,
    stage: offerStage(o.status, o.shoot, today),
    about: o.shoot ?? givenBy.get(o.shoot_id) ?? null,
  }));
}

/** What a row about an offer shows beside it, all by shoot id. */
export type OfferExtras = {
  covers: Map<string, string>;
  /** The conversation that opens with a booking. */
  conversations: Map<string, { id: string; unread: number }>;
};

export async function getOfferExtras(
  supabase: Supabase,
  offers: readonly MyOffer[]
): Promise<OfferExtras> {
  const ids = offers.flatMap((o) => (o.shoot ? [o.shoot.id] : []));
  const won = offers.some((o) => o.status === "accepted");
  const [covers, conversations] = await Promise.all([
    getPublicShootCoverUrlsCached(ids),
    won ? getConversations() : [],
  ]);
  // The public ones are those of open shoots; a booked one is only for its photographer.
  const own = await getShootCoverUrls(
    supabase,
    ids.filter((id) => !covers.has(id))
  );
  return {
    covers: new Map([...covers, ...own]),
    conversations: new Map(
      conversations.map((c) => [c.shootId, { id: c.id, unread: c.unreadCount }])
    ),
  };
}

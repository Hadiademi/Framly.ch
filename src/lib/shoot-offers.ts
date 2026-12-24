import "server-only";
import { kmBetween, locate, type Location } from "@/lib/locate";
import { getLeadPhotos } from "@/lib/photographer-photos";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type OfferPerson = {
  id: string;
  name: string;
  city: string | null;
  verified: boolean;
  /** Year they joined Framly. */
  since: number;
  /** Kilometres from their town to the shoot; null when one of them is not on the map. */
  km: number | null;
  /** Their town, for the relief that stands in for a missing photo. */
  place: { x: number; y: number } | null;
  photo: StoredPhoto | null;
  rating: { avg: number; count: number };
  completedShoots: number;
};

export type Offer = {
  id: string;
  amountChf: number;
  message: string;
  createdAt: string;
  /** Null when the photographer's profile is gone. */
  person: OfferPerson | null;
};

/**
 * The offers on a shoot, for the client who posted it (RLS shows a
 * photographer only their own). While it is open those are the ones still
 * waiting for an answer, newest first; afterwards the one that was accepted.
 */
export async function loadOffers(shoot: {
  id: string;
  status: Database["public"]["Enums"]["shoot_status"];
  location: Location;
}) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bids")
    .select(
      "id, amount_chf, message, status, created_at, photographer:profiles!bids_photographer_id_fkey(id, display_name, city, canton, created_at)"
    )
    .eq("shoot_id", shoot.id)
    .order("created_at", { ascending: false });
  const all = data ?? [];
  const wanted = shoot.status === "open" ? "pending" : "accepted";
  const shown = all.filter((b) => b.status === wanted);
  const ids = shown.flatMap((b) => (b.photographer ? [b.photographer.id] : []));

  const [{ data: ratings }, { data: details }, photos, completed] =
    ids.length > 0
      ? await Promise.all([
          supabase
            .from("photographer_ratings")
            .select("photographer_id, avg_rating, review_count")
            .in("photographer_id", ids),
          supabase
            .from("photographer_details")
            .select("profile_id, verification_status")
            .in("profile_id", ids),
          getLeadPhotos(ids),
          // Few people per shoot, so one small call each.
          Promise.all(
            ids.map(async (id) => {
              const { data: count } = await supabase.rpc("photographer_completed_shoots_count", {
                p_photographer_id: id,
              });
              return [id, Number(count ?? 0)] as const;
            })
          ),
        ])
      : [{ data: [] }, { data: [] }, new Map<string, StoredPhoto[]>(), []];
  const ratingOf = new Map(
    (ratings ?? []).map((r) => [
      r.photographer_id,
      { avg: r.avg_rating ?? 0, count: r.review_count ?? 0 },
    ])
  );
  const verified = new Set(
    (details ?? []).filter((d) => d.verification_status === "verified").map((d) => d.profile_id)
  );
  const completedOf = new Map(completed);

  const offers = shown.map(({ photographer: p, ...bid }): Offer => {
    const home = p ? locate(p.city, p.canton) : null;
    return {
      id: bid.id,
      amountChf: bid.amount_chf,
      message: bid.message,
      createdAt: bid.created_at,
      person: p
        ? {
            id: p.id,
            name: p.display_name,
            city: p.city,
            verified: verified.has(p.id),
            since: new Date(p.created_at).getFullYear(),
            km: home && kmBetween(home, shoot.location),
            place: home?.place ? { x: home.place.x, y: home.place.y } : null,
            photo: photos.get(p.id)?.[0] ?? null,
            rating: ratingOf.get(p.id) ?? { avg: 0, count: 0 },
            completedShoots: completedOf.get(p.id) ?? 0,
          }
        : null,
    };
  });

  return {
    offers,
    /** How many were declined, withdrawn or not chosen. */
    past: all.length - shown.length,
    /** Everybody who has ever sent a price for it, to leave them out of invitations. */
    bidders: all.flatMap((b) => (b.photographer ? [b.photographer.id] : [])),
  };
}

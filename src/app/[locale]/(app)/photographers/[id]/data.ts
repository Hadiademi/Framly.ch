import "server-only";
import { avatarSrc } from "@/lib/avatar-url";
import { unstable_cache } from "next/cache";
import type { ShootChoice } from "@/components/invite-photographer-button";
import { zurichDateString } from "@/lib/billing/zurich";
import { zurichDayKey } from "@/lib/format";
import { resolveLinks } from "@/lib/links";
import { getStoredPhoto } from "@/lib/portfolio-photo";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

/** How many reviews the page shows; the average counts all of them. */
const REVIEW_LIMIT = 10;

/** "Lena & Tobias Keller" -> "Lena K.": enough to see that a person wrote it. */
function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * Everything on a photographer's page that is the same for every reader, or
 * null when there is no such photographer. Cached for five minutes and by tag
 * (editing the profile clears it), so what depends on the viewer must never
 * come in here.
 */
export function getPublicProfile(id: string) {
  return unstable_cache(
    async () => {
      const supabase = createPublicClient();
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, display_name, role, city, canton, bio, avatar_url, created_at, is_suspended")
        .eq("id", id)
        .maybeSingle();
      if (!profile || profile.role !== "photographer") return null;

      const [
        { data: details },
        { data: images },
        { data: rating },
        { data: completedShoots },
        { data: booked },
        { data: reviews },
        { data: unavailable },
        { data: plan },
      ] = await Promise.all([
        supabase
          .from("photographer_details")
          .select(
            "specialties, coverage_cantons, hourly_rate_chf, website_url, instagram_url, links, verification_status, disciplines, cover_path"
          )
          .eq("profile_id", id)
          .maybeSingle(),
        supabase
          .from("portfolio_images")
          .select("id, storage_path, caption")
          .eq("photographer_id", id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("photographer_ratings")
          .select("avg_rating, review_count")
          .eq("photographer_id", id)
          .maybeSingle(),
        // Shoots and bids are not public; this SECURITY DEFINER function
        // gives away nothing but the number.
        supabase.rpc("photographer_completed_shoots_count", { p_photographer_id: id }),
        supabase.rpc("photographer_booked_dates", { p_photographer_id: id }),
        supabase
          .from("reviews")
          .select("id, rating, comment, created_at, client_id, reply")
          .eq("photographer_id", id)
          .order("created_at", { ascending: false })
          .limit(REVIEW_LIMIT),
        supabase
          .from("photographer_unavailable")
          .select("date")
          .eq("photographer_id", id)
          .gte("date", zurichDateString(new Date()))
          .order("date", { ascending: true }),
        supabase
          .from("photographer_effective_tier")
          .select("effective_tier")
          .eq("profile_id", id)
          .maybeSingle(),
      ]);

      const reviewerIds = [...new Set((reviews ?? []).map((r) => r.client_id))];
      const { data: reviewers } = reviewerIds.length
        ? await supabase.from("profiles").select("id, display_name").in("id", reviewerIds)
        : { data: [] };
      const nameOf = new Map((reviewers ?? []).map((p) => [p.id, p.display_name]));

      // The cover is often a banner with text on it, so it only stands in for
      // a missing portfolio.
      const cover = details?.cover_path;
      const stored = images?.length
        ? images
        : cover
          ? [{ id: "cover", storage_path: cover, caption: null }]
          : [];

      return {
        id: profile.id,
        suspended: profile.is_suspended,
        name: profile.display_name,
        city: profile.city,
        canton: profile.canton,
        bio: profile.bio?.trim() || null,
        since: Number(zurichDayKey(profile.created_at).slice(0, 4)),
        avatarUrl: avatarSrc(supabase, profile.avatar_url),
        verified: details?.verification_status === "verified",
        topPartner: plan?.effective_tier === "premium",
        photos: await Promise.all(
          stored.map(async (image) => ({
            ...(await getStoredPhoto(image.storage_path)),
            id: image.id,
            caption: image.caption,
          }))
        ),
        portfolioCount: images?.length ?? 0,
        types: details?.specialties ?? [],
        disciplines: details?.disciplines ?? [],
        coverage: [...new Set(details?.coverage_cantons ?? [])],
        hourlyRate: details?.hourly_rate_chf ?? null,
        // Falls back to the legacy website/instagram columns (see lib/links.ts).
        links: resolveLinks(details ?? null),
        rating: { avg: rating?.avg_rating ?? 0, count: rating?.review_count ?? 0 },
        completedShoots: completedShoots ?? 0,
        reviews: (reviews ?? []).map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          reply: r.reply,
          day: zurichDayKey(r.created_at),
          by: shortName(nameOf.get(r.client_id) ?? ""),
        })),
        // Blocked by hand or booked: nobody else can have them on those days.
        busyDates: [...new Set([...(unavailable ?? []).map((row) => row.date), ...(booked ?? [])])],
      };
    },
    ["photographer-profile", id],
    { revalidate: 300, tags: [`photographer:${id}`] }
  )();
}

export type PublicProfile = NonNullable<Awaited<ReturnType<typeof getPublicProfile>>>;

export async function isFavorite(viewerId: string, photographerId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("favorites")
    .select("photographer_id")
    .eq("user_id", viewerId)
    .eq("photographer_id", photographerId)
    .maybeSingle();
  return data !== null;
}

/**
 * A client's own open shoots, each with where it stands with this
 * photographer. The one the page is about comes first: the one they already
 * sent an offer for, otherwise the newest.
 */
export async function getShootChoices(
  clientId: string,
  { id: photographerId, busyDates }: PublicProfile
): Promise<(ShootChoice & { canton: string })[]> {
  const supabase = await createClient();
  const { data: shoots } = await supabase
    .from("shoots")
    .select("id, title, location_city, canton, shoot_date")
    .eq("client_id", clientId)
    .eq("status", "open")
    .eq("is_suspended", false)
    .gte("shoot_date", zurichDateString(new Date()))
    .order("created_at", { ascending: false });
  if (!shoots?.length) return [];

  const ids = shoots.map((s) => s.id);
  const [{ data: bids }, { data: invitations }] = await Promise.all([
    supabase
      .from("bids")
      .select("shoot_id, amount_chf")
      .eq("photographer_id", photographerId)
      .eq("status", "pending")
      .in("shoot_id", ids),
    supabase
      .from("shoot_invitations")
      .select("shoot_id")
      .eq("photographer_id", photographerId)
      .in("shoot_id", ids),
  ]);
  const offers = new Map((bids ?? []).map((b) => [b.shoot_id, b.amount_chf]));
  const invited = new Set((invitations ?? []).map((i) => i.shoot_id));

  return shoots
    .map((s) => ({
      id: s.id,
      title: s.title,
      city: s.location_city,
      canton: s.canton,
      date: s.shoot_date,
      offer: offers.get(s.id) ?? null,
      invited: invited.has(s.id),
      busy: busyDates.includes(s.shoot_date),
    }))
    .sort((a, b) => Number(b.offer !== null) - Number(a.offer !== null));
}

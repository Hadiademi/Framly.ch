import "server-only";
import { zurichDateString } from "@/lib/billing/zurich";
import { effectivePlan, getBidQuotaUsage, type SubRow } from "@/lib/billing/entitlements";
import { zurichDayKey } from "@/lib/format";
import { resolveLinks } from "@/lib/links";
import { getMyOffers } from "@/lib/my-offers";
import { getStoredPhoto } from "@/lib/portfolio-photo";
import { createClient } from "@/lib/supabase/server";

type Subscription = NonNullable<SubRow> & {
  cancel_at_period_end: boolean;
  stripe_customer_id: string | null;
};

/** Everything on a photographer's own page, from their own rows. */
export async function getOwnProfile(id: string) {
  const supabase = await createClient();
  const now = new Date();
  const today = zurichDateString(now);

  const [
    { data: details },
    { data: images },
    { data: blocked },
    { data: reviews },
    { data: subscription },
    quota,
    offers,
    { data: completed },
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
      .from("photographer_unavailable")
      .select("date")
      .eq("photographer_id", id)
      .gte("date", today),
    supabase
      .from("reviews")
      .select("id, rating, comment, created_at, client_id, reply")
      .eq("photographer_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("subscriptions")
      .select(
        "plan, status, source, current_period_end, comp_until, cancel_at_period_end, stripe_customer_id"
      )
      .eq("user_id", id)
      .maybeSingle<Subscription>(),
    getBidQuotaUsage(supabase, id, now),
    getMyOffers(supabase, id, today),
    supabase.rpc("photographer_completed_shoots_count", { p_photographer_id: id }),
  ]);

  const clientIds = [...new Set((reviews ?? []).map((r) => r.client_id))];
  const [{ data: clients }, photos, cover] = await Promise.all([
    clientIds.length > 0
      ? supabase.from("profiles").select("id, display_name").in("id", clientIds)
      : { data: [] },
    Promise.all(
      (images ?? []).map(async ({ id, caption, storage_path }) => ({
        id,
        caption,
        ...(await getStoredPhoto(storage_path)),
      }))
    ),
    details?.cover_path ? getStoredPhoto(details.cover_path) : null,
  ]);
  const nameOf = new Map((clients ?? []).map((c) => [c.id, c.display_name]));

  return {
    today,
    details: details && {
      disciplines: details.disciplines ?? [],
      specialties: details.specialties ?? [],
      cantons: details.coverage_cantons ?? [],
      hourlyRate: details.hourly_rate_chf,
      links: resolveLinks(details),
    },
    verification: details?.verification_status ?? "unverified",
    photos,
    cover,
    blocked: (blocked ?? []).map((row) => row.date),
    booked: offers.flatMap((o) => (o.stage === "booked" && o.shoot ? [o.shoot.shoot_date] : [])),
    offersSent: offers.length,
    completed: completed ?? 0,
    reviews: (reviews ?? []).map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      reply: r.reply,
      day: zurichDayKey(r.created_at),
      by: nameOf.get(r.client_id) ?? "",
    })),
    plan: { ...effectivePlan(subscription, now), used: quota.used, limit: quota.limit },
    subscription,
  };
}

export type OwnProfile = Awaited<ReturnType<typeof getOwnProfile>>;
export type OwnReview = OwnProfile["reviews"][number];

/** How much a client has done on Framly so far. */
export async function getClientNumbers(id: string) {
  const supabase = await createClient();
  const count = { count: "exact", head: true } as const;
  const [shoots, booked, reviews] = await Promise.all([
    supabase.from("shoots").select("id", count).eq("client_id", id),
    supabase
      .from("shoots")
      .select("id", count)
      .eq("client_id", id)
      .in("status", ["assigned", "completed"]),
    supabase.from("reviews").select("id", count).eq("client_id", id),
  ]);
  return {
    shoots: shoots.count ?? 0,
    booked: booked.count ?? 0,
    reviews: reviews.count ?? 0,
  };
}

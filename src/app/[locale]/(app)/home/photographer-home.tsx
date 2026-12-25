import { unstable_cache } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { nearestFirst } from "@/components/landing/near";
import { Fact, Facts } from "@/components/kit/rows";
import { Heading, HeadRow, Section, TextLink, Title } from "@/components/kit/text";
import { budgetText, whenText, whereText } from "@/components/kit/words";
import { OfferRows } from "@/components/offer-rows";
import { PhotographerCockpit } from "@/components/photographer-cockpit";
import { ProfileChecklist } from "@/components/profile-checklist";
import { buttonClass } from "@/components/ui/button";
import { ShowMomentOnce } from "@/components/ui/moment";
import type { getProfile } from "@/lib/auth";
import { acceptanceRate } from "@/lib/bid-stats";
import { getBidQuotaUsage } from "@/lib/billing/entitlements";
import type { Plan } from "@/lib/billing/plans";
import { zurichDateString } from "@/lib/billing/zurich";
import { formatCHF, formatClockTime } from "@/lib/format";
import { isNewShoot } from "@/lib/live-updates";
import { locate } from "@/lib/locate";
import { getMyOffers, getOfferExtras } from "@/lib/my-offers";
import { scoreProfileCompleteness } from "@/lib/profile-completeness";
import { createClient } from "@/lib/supabase/server";
import { NewShoots, type NewShoot } from "./new-shoots";

type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/** So many lights fit beside the map. */
const LIGHTS = 5;
/** Below this the photographer's own field is filled up with the whole country. */
const MIN_PERSONALIZED_RESULTS = 3;
/** Everything within this many km is "around" the photographer's town. */
const AROUND_KM = 60;
const MAX_SHOOTS = 500;

function dayPart(now: Date): "morning" | "day" | "evening" {
  const hour = Number(formatClockTime(now.toISOString()).slice(0, 2));
  if (hour >= 18 || hour < 4) return "evening";
  return hour < 11 ? "morning" : "day";
}

export async function PhotographerHome({ profile }: { profile: Profile }) {
  const [t, tKit, locale, supabase] = await Promise.all([
    getTranslations("home.pro"),
    getTranslations("kit"),
    getLocale(),
    createClient(),
  ]);
  const now = new Date();
  const today = zurichDateString(now);
  const firstName = profile.display_name?.trim().split(/\s+/)[0] ?? "";

  const readDetails = async () => {
    const { data } = await supabase
      .from("photographer_details")
      .select("coverage_cantons, disciplines, specialties, hourly_rate_chf, verification_status")
      .eq("profile_id", profile.id)
      .maybeSingle();
    return {
      details: data,
      approvalId:
        data?.verification_status === "verified"
          ? await recentApproval(supabase, profile.id, now)
          : null,
    };
  };
  const readOffers = async () => {
    const offers = await getMyOffers(supabase, profile.id, today);
    const bookings = offers
      .filter((o) => o.stage === "booked" && o.shoot && o.shoot.shoot_date >= today)
      .sort((a, b) => (a.shoot?.shoot_date ?? "").localeCompare(b.shoot?.shoot_date ?? ""));
    return { offers, bookings, extras: await getOfferExtras(supabase, bookings, profile.id) };
  };
  const readPlan = async () => {
    // The one source for the plan on this page: the same computation the
    // quota gate uses. The denormalized photographer_effective_tier view can
    // lag behind it, and the page would contradict itself.
    const quota = await getBidQuotaUsage(supabase, profile.id, now);
    return { quota, reach: await getReach(supabase, profile.id, quota.plan, now) };
  };
  const [
    { details, approvalId },
    { count: portfolioCount },
    { quota, reach },
    { offers, bookings, extras },
    { data: openShoots },
  ] = await Promise.all([
    readDetails(),
    supabase
      .from("portfolio_images")
      .select("id", { count: "exact", head: true })
      .eq("photographer_id", profile.id),
    readPlan(),
    readOffers(),
    // Shoots whose date has passed take no more offers (RLS).
    supabase
      .from("shoots")
      .select(
        "id,title,discipline,location_city,canton,shoot_date,start_time,budget_min_chf,budget_max_chf,created_at"
      )
      .eq("status", "open")
      .gte("shoot_date", today)
      .order("created_at", { ascending: false })
      .limit(MAX_SHOOTS),
  ]);
  if (!details) {
    redirect({ href: "/onboarding", locale });
    return null;
  }
  const tier = quota.plan;
  const coverageCantons = details.coverage_cantons ?? [];
  const disciplines = details.disciplines ?? [];
  const specialties = details.specialties ?? [];

  // ── The lights: shoots without an offer yet, first those in the own field.
  const open = openShoots ?? [];
  const offered = new Set(offers.filter((o) => o.status !== "withdrawn").map((o) => o.shoot_id));
  const free = open.filter((s) => !offered.has(s.id));
  const fits = free.filter(
    (s) =>
      (coverageCantons.length === 0 || coverageCantons.includes(s.canton)) &&
      (disciplines.length === 0 || disciplines.includes(s.discipline))
  );
  const personal = coverageCantons.length > 0 && fits.length >= MIN_PERSONALIZED_RESULTS;
  const field = personal ? fits : free;
  const fresh = field.filter((s) => isNewShoot(s.created_at, now));
  const onlyFresh = fresh.length >= MIN_PERSONALIZED_RESULTS || fresh.length === field.length;
  const listed = onlyFresh ? fresh : field;

  const own = locate(profile.city, profile.canton);
  const home = own.exact ? own.place : null;
  const located = listed.map((s) => ({ ...s, ...locate(s.location_city, s.canton) }));
  const nearest = home
    ? nearestFirst(located, home)
    : located.map((s) => ({ ...s, km: null }));
  const fitting = new Set(fits.map((s) => s.id));
  const shown = new Set(
    [...nearest.filter((s) => fitting.has(s.id)), ...nearest.filter((s) => !fitting.has(s.id))]
      .slice(0, LIGHTS)
      .map((s) => s.id)
  );
  const lights: NewShoot[] = nearest
    .filter((s) => shown.has(s.id))
    .map((s) => ({
      id: s.id,
      title: s.title,
      place: s.place,
      where: whereText(tKit, s.location_city, s.km) ?? "",
      terms: `${budgetText(tKit, s.budget_min_chf, s.budget_max_chf)}, ${whenText(tKit, locale, s)}`,
      isNew: !onlyFresh && isNewShoot(s.created_at, now),
    }));
  const around = home && nearest.every((s) => s.km !== null && s.km <= AROUND_KM);
  const second =
    listed.length > 0
      ? t("shoots", {
          fresh: onlyFresh ? "yes" : "no",
          count: listed.length,
          scope: around
            ? t("scopeNear", { place: home.name })
            : t(personal ? "scopeCantons" : "scopeCountry"),
        })
      : t(open.length > 0 ? "allOffered" : "noneOpen");

  // ── What the offers have led to.
  const won = offers.filter((o) => o.status === "accepted");
  const waiting = offers.filter((o) => o.stage === "waiting").length;
  const unlimited = !Number.isFinite(quota.limit);
  const full = !unlimited && quota.used >= quota.limit;

  const completeness = scoreProfileCompleteness({
    hasAvatar: Boolean(profile.avatar_url),
    bioLength: profile.bio?.length ?? 0,
    portfolioCount: portfolioCount ?? 0,
    hasRate: (details.hourly_rate_chf ?? 0) > 0,
    cantonsCount: coverageCantons.length,
    specialtiesCount: specialties.length,
    verificationStatus: details.verification_status ?? "unverified",
  });

  const takesOffers = new Set(open.map((s) => s.id));

  const bold = { b: (chunks: React.ReactNode) => <b>{chunks}</b> };

  return (
    <>
      <div data-night="top" className="pb-10">
        <NewShoots
          shoots={lights}
          from={home}
          after={
            lights.length > 0 ? (
              listed.length > lights.length ? (
                <TextLink href="/shoots" className="self-start">
                  {t("allShoots")}
                </TextLink>
              ) : null
            ) : open.length > 0 ? (
              <Link href="/shoots" className={buttonClass("primary", "lg")}>
                {t("allShoots")}
              </Link>
            ) : coverageCantons.length === 0 || specialties.length === 0 ? (
              <>
                <p className="text-mute">{t("emptyIncomplete")}</p>
                <Link
                  href="/profile#profile.pro-cantons"
                  className={buttonClass("primary", "lg")}
                >
                  {t("completeProfile")}
                </Link>
              </>
            ) : (
              <p className="text-mute">{t("emptyWaiting")}</p>
            )
          }
        >
          <Title second={second}>
            {t("greeting", { part: dayPart(now), name: firstName })}
          </Title>
        </NewShoots>
      </div>

      {approvalId ? <VerifiedMoment approvalId={approvalId} photographerId={profile.id} /> : null}

      <Section>
        <p className="max-w-[24em] text-[clamp(28px,3vw,50px)] font-medium leading-[1.18] tracking-[-0.03em] text-quiet text-pretty [&_b]:font-medium [&_b]:text-ink">
          {unlimited
            ? t.rich("quotaEndless", { ...bold, used: quota.used })
            : full
              ? t.rich("quotaFull", { ...bold, limit: quota.limit })
              : t.rich("quota", { ...bold, used: quota.used, limit: quota.limit })}{" "}
          {won.length > 0
            ? t.rich("won", {
                ...bold,
                won: won.length,
                total: offers.length,
                sum: formatCHF(won.reduce((sum, o) => sum + o.amount_chf, 0)),
              })
            : waiting > 0
              ? t.rich("waiting", { ...bold, count: waiting })
              : null}{" "}
          {reach.views30d === null ? null : t.rich("views", { ...bold, views: reach.views30d })}
        </p>
        {full ? (
          <Link href="/pricing" className={buttonClass("secondary", "lg", "mt-7")}>
            {t("moreOffers")}
          </Link>
        ) : null}
      </Section>

      <Section>
        {offers.length === 0 ? (
          <>
            <Heading second={t("startSecond")} className="pb-7">
              {t("startTitle")}
            </Heading>
            <Facts>
              <Fact
                label={t("startProfile")}
                end={
                  <TextLink href={`/photographers/${profile.id}`}>{t("startProfileLink")}</TextLink>
                }
              >
                {t("startProfileText")}
              </Fact>
              <Fact
                label={t("startShoot")}
                end={<TextLink href="/shoots">{t("startShootLink")}</TextLink>}
              >
                {t("startShootText")}
              </Fact>
              <Fact label={t("startPrice")}>{t("startPriceText")}</Fact>
            </Facts>
          </>
        ) : (
          <>
            <HeadRow>
              <Heading second={bookings.length === 0 ? t("nothingBooked") : undefined}>
                {t("next")}
              </Heading>
              <TextLink href="/my-bids">{t("allOffers")}</TextLink>
            </HeadRow>
            {bookings.length > 0 ? (
              <OfferRows offers={bookings} extras={extras} now={now} today={today} />
            ) : null}
          </>
        )}
      </Section>

      {completeness.score < 100 ? (
        <Section>
          <ProfileChecklist result={completeness} userId={profile.id} />
        </Section>
      ) : (
        // Draws nothing any more, but still marks the moment it got there.
        <ProfileChecklist result={completeness} userId={profile.id} />
      )}

      <PhotographerCockpit
        tier={tier}
        quotaLimit={quota.limit}
        benchmark={reach.benchmark}
        ownRate={acceptanceRate(offers)}
        viewers={reach.viewers.map((v) => ({ ...v, takesOffers: takesOffers.has(v.shoot_id) }))}
      />
    </>
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** ISO time 30 days back. */
function monthAgo(now: Date): string {
  const since = new Date(now);
  since.setDate(since.getDate() - 30);
  return since.toISOString();
}

/** The bell's message that an admin has verified them, while it is recent. */
async function recentApproval(supabase: Supabase, userId: string, now: Date) {
  const { data } = await supabase
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "verification_approved")
    .gte("created_at", monthAgo(now))
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

/**
 * Verification is decided by an admin while the photographer is away; the
 * bell says so, and the first home visit after a recent approval marks it.
 */
async function VerifiedMoment({
  approvalId,
  photographerId,
}: {
  approvalId: string;
  photographerId: string;
}) {
  const [tv, tMoments] = await Promise.all([
    getTranslations("moments.verified"),
    getTranslations("moments"),
  ]);
  return (
    <ShowMomentOnce
      id={`verified:${approvalId}`}
      moment={{
        emblem: "shield",
        title: tv("title"),
        body: tv("body"),
        primary: { label: tv("view"), href: `/photographers/${photographerId}` },
        secondary: { label: tMoments("close") },
      }}
    />
  );
}

/** Who has looked at the profile; only the tiers that may see these numbers ask for them. */
async function getReach(supabase: Supabase, userId: string, tier: Plan, now: Date) {
  if (tier !== "standard" && tier !== "premium") {
    return { views30d: null, benchmark: null, viewers: [] };
  }
  const since = monthAgo(now).slice(0, 10);
  // The platform median is a single global aggregate over `bids` — identical
  // for every premium viewer — so it's cached to avoid re-scanning on every
  // home load. Deliberately kept on the request-scoped `supabase` client
  // (NOT createPublicClient()): platform_median_acceptance_rate() is
  // SECURITY DEFINER and re-checks the CALLER's own entitlement via
  // auth.uid() internally (defense-in-depth against a UI bypass), so an
  // anon client would always see auth.uid() IS NULL and always get NULL
  // back. That's safe to cache here specifically because this call only
  // ever happens below the uncached, per-request `tier === "premium"`
  // check — every cache miss that runs this closure is already known to be
  // a premium caller, and the resulting number doesn't depend on WHICH
  // premium viewer asks, only on entitlement (checked outside the cache).
  const getCachedBenchmark = unstable_cache(
    async () => {
      const { data } = await supabase.rpc("platform_median_acceptance_rate");
      return data ?? null;
    },
    ["platform-benchmark"],
    { revalidate: 300, tags: ["platform-benchmark"] }
  );
  const [views, benchmark, viewers] = await Promise.all([
    supabase.rpc("photographer_view_count", { p_photographer_id: userId, p_since: since }),
    tier === "premium" ? getCachedBenchmark() : null,
    tier === "premium" ? supabase.rpc("premium_profile_viewers", { p_since: since }) : null,
  ]);
  return {
    views30d: views.data ?? 0,
    benchmark: benchmark === null ? null : Number(benchmark),
    viewers: viewers?.data ?? [],
  };
}

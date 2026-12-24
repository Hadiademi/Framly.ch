import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { nearestFirst } from "@/components/landing/near";
import { actionsClass, Heading, Section, TextLink, Title } from "@/components/kit/text";
import { budgetText, whenText, whereText } from "@/components/kit/words";
import { Pagination } from "@/components/pagination";
import { ShootFilters, type ShootSearch } from "@/components/shoot-filters";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getProfile } from "@/lib/auth";
import { zurichDateString } from "@/lib/billing/zurich";
import { budgetMaxFilter } from "@/lib/budget-filter";
import { cantonLocative } from "@/lib/canton-names";
import { isNewShoot } from "@/lib/live-updates";
import { findPlace, locate } from "@/lib/locate";
import { hasPublicOpenShoots } from "@/lib/open-shoots";
import { postShootHref } from "@/lib/post-shoot-href";
import { buildAlternates } from "@/lib/seo";
import { NOINDEX } from "@/lib/seo-indexing";
import { createClient } from "@/lib/supabase/server";
import { distanceKm } from "@/lib/swiss-places";
import { CANTONS, SHOOT_TYPES } from "@/lib/validation/photographer";
import { OpenShoots } from "./open-shoots";

export const dynamic = "force-dynamic";

const PER_PAGE = 20;
/** Sorting by distance and the map need all of them, not one page. */
const MAX_SHOOTS = 500;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    title: t("shootsTitle"),
    description: t("shootsDescription"),
    alternates: buildAlternates(locale, "/shoots"),
    // An empty list is not a search result; indexable again with the next shoot.
    robots: (await hasPublicOpenShoots()) ? undefined : NOINDEX,
  };
}

const oneOf = <T extends string>(list: readonly T[], value?: string): T | undefined =>
  list.find((x) => x === value);

/** A whole number above 0, or nothing. */
const positive = (value?: string): number | undefined => {
  const n = Math.floor(Number(value));
  return n > 0 && Number.isFinite(n) ? n : undefined;
};

export default async function BrowseShootsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<keyof ShootSearch | "page", string>>>;
}) {
  const [profile, sp, locale, t, tKit, tNav, supabase] = await Promise.all([
    getProfile(),
    searchParams,
    getLocale(),
    getTranslations("browse"),
    getTranslations("kit"),
    getTranslations("nav"),
    createClient(),
  ]);
  const photographer = profile?.role === "photographer";
  const canton = oneOf(CANTONS, sp.canton);
  const type = oneOf(SHOOT_TYPES, sp.type);
  const discipline = oneOf(["photo", "video"] as const, sp.discipline);
  const budgetMax = positive(sp.budgetMax);
  const q = sp.q?.trim();

  // Distances count from the picked place, and without one from the own town.
  const own = profile?.city ? locate(profile.city, profile.canton) : null;
  const home = own?.exact ? own.place : null;
  const picked = findPlace(sp.near);
  const from = picked ?? home;
  const km = from ? positive(sp.km) : undefined;
  const search: ShootSearch = {
    type,
    canton,
    discipline,
    budgetMax: budgetMax?.toString(),
    q,
    near: picked?.name,
    km: km?.toString(),
    sort: sp.sort === "new" && from && !km ? "new" : undefined,
  };

  // Shoots whose date has passed take no more offers (RLS), so nobody sees them.
  let query = supabase
    .from("shoots")
    .select(
      "id,title,discipline,location_city,canton,shoot_date,start_time,duration_hours,budget_min_chf,budget_max_chf,created_at"
    )
    .eq("status", "open")
    .gte("shoot_date", zurichDateString(new Date()));
  if (canton) query = query.eq("canton", canton);
  if (type) query = query.eq("type", type);
  if (discipline) query = query.eq("discipline", discipline);
  // The whole range has to fit; shoots with an open budget stay, they may well fit.
  if (budgetMax) query = query.or(budgetMaxFilter(budgetMax));
  if (q) query = query.ilike("title", `%${q}%`);

  const [{ data }, { data: myBids }] = await Promise.all([
    query.order("created_at", { ascending: false }).limit(MAX_SHOOTS),
    // Withdrawn ones do not count: there a new offer is possible.
    photographer
      ? supabase
          .from("bids")
          .select("shoot_id, status")
          .eq("photographer_id", profile.id)
          .neq("status", "withdrawn")
      : Promise.resolve({ data: [] as { shoot_id: string; status: string }[] }),
  ]);
  const offers = new Map(
    (myBids ?? []).map((b) => [b.shoot_id, b.status === "declined" ? "declined" : "sent"] as const)
  );
  const now = new Date();

  const located = (data ?? []).map((s) => ({ ...s, ...locate(s.location_city, s.canton) }));
  const found = (
    from ? nearestFirst(located, from) : located.map((s) => ({ ...s, km: null }))
  ).filter((s) => !km || !from || (s.place && distanceKm(s.place, from) <= km));
  if (search.sort) found.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const isNew = (s: (typeof found)[number]) => isNewShoot(s.created_at, now) && !offers.has(s.id);
  const fresh = found.filter(isNew).length;

  const totalPages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(totalPages, positive(sp.page) ?? 1);
  const lines = found.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((s) => ({
    id: s.id,
    title: s.title,
    where: whereText(tKit, s.location_city, s.km) ?? "",
    when: [
      whenText(tKit, locale, s),
      tKit("hours", { hours: s.duration_hours }),
      s.discipline === "video" ? t("video") : null,
    ]
      .filter(Boolean)
      .join(", "),
    budget: budgetText(tKit, s.budget_min_chf, s.budget_max_chf),
    isNew: isNew(s),
    offer: offers.get(s.id) ?? null,
  }));

  const filtered = !!(type || canton || discipline || budgetMax || q || km);
  const scope =
    km && from
      ? t("scopeKm", { place: from.name, km })
      : canton
        ? cantonLocative(canton, locale)
        : t("scopeCountry");

  return (
    <div data-night="page">
      <OpenShoots
        lights={found.map(({ id, title, place }) => ({ id, title, place }))}
        lines={lines}
        from={from}
        below={
          <>
            {lines.length > 0 ? (
              <Pagination
                page={page}
                totalPages={totalPages}
                params={search}
                basePath="/shoots"
              />
            ) : filtered ? (
              <EmptyState
                title={t("empty")}
                action={
                  <Link
                    href={picked ? { pathname: "/shoots", query: { near: picked.name } } : "/shoots"}
                    className={buttonClass("secondary")}
                  >
                    {t("showAll")}
                  </Link>
                }
              />
            ) : (
              // Nothing at all is open: that is not the reader's filter's fault.
              <EmptyState
                description={t(photographer ? "emptyColdPhotographer" : "emptyCold")}
                action={
                  photographer ? (
                    <Link href="/profile" className={buttonClass("secondary")}>
                      {t("emptyColdCta")}
                    </Link>
                  ) : undefined
                }
              />
            )}
          </>
        }
      >
        <div className="flex flex-col gap-[clamp(14px,1.8vw,26px)]">
          <Title
            second={t("found", {
              count: found.length,
              // "Basel-Stadt" stays in one piece.
              scope: scope.replaceAll("-", "\u2011"),
              fresh,
              news: fresh === 0 ? "none" : fresh === found.length ? "all" : "some",
            })}
          >
            {t("title")}
          </Title>
          <ShootFilters search={search} place={from?.name ?? null} home={home?.name ?? null} />
        </div>
      </OpenShoots>

      {photographer ? null : (
        <Section>
          <Heading second={t(profile ? "clientSecond" : "visitorSecond")}>
            {t(profile ? "clientTitle" : "visitorTitle")}
          </Heading>
          <div className={`${actionsClass} pt-7`}>
            {profile ? (
              <Link href="/shoots/new" className={buttonClass("primary", "lg")}>
                {tNav("createShoot")}
              </Link>
            ) : (
              <>
                <Link
                  href={{ pathname: "/register", query: { role: "photographer" } }}
                  className={buttonClass("primary", "lg")}
                >
                  {t("visitorCta")}
                </Link>
                <TextLink href={postShootHref(null)}>{t("visitorPost")}</TextLink>
              </>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}

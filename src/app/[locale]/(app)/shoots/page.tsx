import { budgetMaxFilter } from "@/lib/budget-filter";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CANTONS, SHOOT_TYPES } from "@/lib/validation/photographer";
import { ShootCard } from "@/components/shoot-card";
import { isNewShoot } from "@/lib/live-updates";
import { getPublicShootCoverUrlsCached } from "@/lib/shoot-cover-cached";
import { ShootFilters } from "@/components/shoot-filters";
import { PageHeading } from "@/components/section-label";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { buildAlternates } from "@/lib/seo";
import { hasPublicOpenShoots } from "@/lib/open-shoots";
import { NOINDEX } from "@/lib/seo-indexing";

export const dynamic = "force-dynamic";

const PER_PAGE = 12;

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

export default async function BrowseShootsPage({
  searchParams,
}: {
  searchParams: Promise<{
    canton?: string;
    type?: string;
    discipline?: string;
    budgetMax?: string;
    q?: string;
    page?: string;
  }>;
}) {
  // Public browse: anon visitors see open shoots; the "post" CTA is client-only.
  const profile = await getProfile();

  const sp = await searchParams;
  const canton = sp.canton;
  const type = sp.type;
  const discipline = sp.discipline;
  const budgetMax = sp.budgetMax;
  const q = sp.q?.trim();
  const page = Math.max(1, Number(sp.page) || 1);

  const t = await getTranslations("browse");
  const tNav = await getTranslations("nav");
  const supabase = await createClient();

  // Only open shoots whose date hasn't passed — stale past-date shoots are inert
  // (they can no longer receive bids, enforced in RLS) so they leave the browse.
  const today = new Date().toISOString().slice(0, 10);
  let query = supabase
    .from("shoots")
    .select(
      "id,title,type,discipline,location_city,canton,shoot_date,duration_hours,budget_min_chf,budget_max_chf,created_at",
      { count: "exact" }
    )
    .eq("status", "open")
    .gte("shoot_date", today);

  if (canton && (CANTONS as readonly string[]).includes(canton)) {
    query = query.eq("canton", canton as (typeof CANTONS)[number]);
  }

  if (type && (SHOOT_TYPES as readonly string[]).includes(type)) {
    query = query.eq("type", type as (typeof SHOOT_TYPES)[number]);
  }

  if (discipline === "photo" || discipline === "video") {
    query = query.eq("discipline", discipline);
  }

  const budgetMaxNum = budgetMax ? Number(budgetMax) : NaN;
  if (!isNaN(budgetMaxNum) && budgetMaxNum > 0) {
    // "Budget up to X" means the shoot's whole range fits within X — match on
    // the ceiling, not the floor (otherwise a 500–3000 shoot shows for a 1000
    // cap because its minimum happens to be low).
    // Open-budget shoots ("Noch unklar") stay visible: they may well fit.
    query = query.or(budgetMaxFilter(budgetMaxNum));
  }

  if (q) {
    query = query.ilike("title", `%${q}%`);
  }

  query = query
    .order("created_at", { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);

  const { data: shoots, count } = await query;
  const list = shoots ?? [];
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));

  // Each card prefers the shoot's own uploaded photo over the stock art. A
  // photographer also sees at a glance which shoots already have their offer
  // (withdrawn ones don't count — they can bid again) and which are new.
  const [covers, { data: myBids }] = await Promise.all([
    getPublicShootCoverUrlsCached(list.map((s) => s.id)),
    profile?.role === "photographer" && list.length
      ? supabase
          .from("bids")
          .select("shoot_id")
          .eq("photographer_id", profile.id)
          .neq("status", "withdrawn")
          .in("shoot_id", list.map((s) => s.id))
      : Promise.resolve({ data: [] as { shoot_id: string }[] }),
  ]);
  const bidOn = new Set((myBids ?? []).map((b) => b.shoot_id));
  const now = new Date();

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <PageHeading title={t("title")} count={total} />
        {profile?.role === "client" && (
          <Link
            href="/shoots/new"
            className="press mt-2 hidden shrink-0 items-center gap-1.5 bg-ink px-5 py-3 text-sm font-medium text-paper sm:inline-flex"
          >
            <span className="text-base leading-none">+</span>
            {tNav("create")}
          </Link>
        )}
      </div>

      {/* Sidebar + grid */}
      <div className="lg:grid lg:grid-cols-[200px_1fr] lg:gap-14">
        <aside className="mb-8 lg:mb-0">
          <ShootFilters />
        </aside>

        <div>
          {list.length === 0 ? (
            // Cold start (no filters, table simply empty) must not blame the
            // user's filters — say honestly that the marketplace is young and
            // point photographers at the one thing that pays off meanwhile.
            !canton && !type && !discipline && !budgetMax && !q ? (
              <EmptyState
                title={t("emptyColdTitle")}
                description={t("emptyColdBody")}
                action={
                  profile?.role === "photographer" ? (
                    <Link
                      href="/profile"
                      className="press inline-block bg-ink px-4 py-2.5 label text-paper"
                    >
                      {t("emptyColdCta")}
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <EmptyState description={t("empty")} />
            )
          ) : (
            <div
              data-testid="browse-list"
              className="grid gap-x-6 gap-y-10 sm:grid-cols-2"
            >
              {list.map((s) => (
                <Link key={s.id} href={`/shoots/${s.id}`} className="press block">
                  <ShootCard
                    shoot={s}
                    coverUrl={covers.get(s.id)}
                    isNew={isNewShoot(s.created_at, now)}
                    bidSent={bidOn.has(s.id)}
                  />
                </Link>
              ))}
            </div>
          )}

          <Pagination
            page={page}
            totalPages={totalPages}
            params={{ canton, type, discipline, budgetMax, q }}
            basePath="/shoots"
          />
        </div>
      </div>
    </div>
  );
}

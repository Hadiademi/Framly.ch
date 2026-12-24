import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MIDDLE } from "@/components/kit/map";
import { Section, Title } from "@/components/kit/text";
import { Pagination } from "@/components/pagination";
import { PhotographerFilters } from "@/components/photographer-filters";
import { PhotographerFinder } from "@/components/photographer-finder";
import { PopularSearches } from "@/components/popular-searches";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getProfile } from "@/lib/auth";
import { cantonLocative } from "@/lib/canton-names";
import type { DirectoryParams, RawParams } from "@/lib/directory-params";
import { searchDirectory, toDots, toPeople } from "@/lib/directory-search";
import { locate } from "@/lib/locate";
import { getActiveCantonTypeCombos } from "@/lib/photographer-landing-combos";
import { postShootHref } from "@/lib/post-shoot-href";
import { buildAlternates } from "@/lib/seo";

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
    title: t("photographersTitle"),
    description: t("photographersDescription"),
    alternates: buildAlternates(locale, "/photographers"),
  };
}

export default async function PhotographersDirectoryPage({
  params: routeParams,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<RawParams>;
}) {
  const [{ locale }, raw] = await Promise.all([routeParams, searchParams]);
  const [{ params, near, found }, viewer, t] = await Promise.all([
    searchDirectory(raw),
    getProfile(),
    getTranslations("directory"),
  ]);

  // The list is ranked in memory (it spans several tables) and the directory
  // is small. If it grows large, promote the ranking into a materialized view
  // and paginate in SQL.
  const totalPages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Math.floor(Number(raw.page)) || 1));
  const people = await toPeople(found.slice((page - 1) * PER_PAGE, page * PER_PAGE));

  const home = viewer ? locate(viewer.city, viewer.canton) : null;
  const unfiltered = Object.keys(params).every((key) => key === "sort" || key === "near");

  const { sort, canton } = params;
  const second =
    sort === "price"
      ? t("cheapestFirst")
      : sort === "newest"
        ? t("newestFirst")
        : near && !sort
          ? t("nearestFirst", { place: near.name })
          : canton
            ? t("worksIn", { inCanton: cantonLocative(canton, locale) })
            : t("everywhere");

  return (
    <>
      <PhotographerFinder
        people={people}
        dots={toDots(found)}
        near={near}
        focus={near ?? (canton && locate(null, canton).place) ?? MIDDLE}
      >
        <Title second={second}>{t("title")}</Title>
        <PhotographerFilters
          params={params}
          count={found.length}
          home={home?.exact && home.place ? home.place.name : null}
          canSave={!!viewer}
        />
      </PhotographerFinder>

      {found.length === 0 ? (
        <Section space="near">
          <NobodyFound params={params} unfiltered={unfiltered} role={viewer?.role} />
        </Section>
      ) : null}

      {totalPages > 1 ? (
        <Section space="near">
          <Pagination
            page={page}
            totalPages={totalPages}
            params={params}
            basePath="/photographers"
          />
        </Section>
      ) : null}

      {/* Links into the canton pages, so crawlers and visitors find them; only
          here, where nobody has narrowed the search yet. */}
      {unfiltered ? (
        <PopularSearches combos={await getActiveCantonTypeCombos()} locale={locale} />
      ) : null}
    </>
  );
}

/**
 * Without a filter an empty directory means the marketplace is young: it says
 * so and leads to what helps (posting a shoot) instead of blaming filters
 * nobody touched.
 */
async function NobodyFound({
  params,
  unfiltered,
  role,
}: {
  params: DirectoryParams;
  unfiltered: boolean;
  role: string | undefined;
}) {
  const t = await getTranslations("directory");
  const tNav = await getTranslations("nav");
  const postShoot =
    role === "photographer" ? null : (
      <Link href={postShootHref(role)} className={buttonClass("primary", "lg")}>
        {tNav("createShoot")}
      </Link>
    );
  if (unfiltered) {
    return (
      <EmptyState title={t("emptyColdTitle")} description={t("emptyColdBody")} action={postShoot} />
    );
  }
  const all = (
    <Link
      href="/photographers"
      className={buttonClass(params.saved || !postShoot ? "primary" : "secondary", "lg")}
    >
      {t("emptyAll")}
    </Link>
  );
  if (params.saved && Object.keys(params).length === 1) {
    return (
      <EmptyState title={t("emptySavedTitle")} description={t("emptySaved")} action={all} />
    );
  }
  return (
    <EmptyState
      title={t("emptyTitle")}
      description={t("empty")}
      action={
        <div className="flex flex-wrap gap-3">
          {params.saved ? null : postShoot}
          {all}
        </div>
      }
    />
  );
}

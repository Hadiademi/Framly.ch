import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MIDDLE } from "@/components/kit/map";
import { leadClass, Section, TextLink, Title } from "@/components/kit/text";
import { PhotographerFinder } from "@/components/photographer-finder";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cantonLocative } from "@/lib/canton-names";
import { searchDirectory, toDots, toPeople } from "@/lib/directory-search";
import { directoryHref } from "@/lib/directory-params";
import { safeJsonLd } from "@/lib/json-ld";
import { locate } from "@/lib/locate";
import { buildAlternates } from "@/lib/seo";
import { NOINDEX, isLandingIndexable } from "@/lib/seo-indexing";
import { CANTONS, SHOOT_TYPES } from "@/lib/validation/photographer";

// NOTE ON THE FOLDER NAME: this route lives at `photographers/[id]/[type]`,
// reusing the `id` segment name from the sibling `photographers/[id]/page.tsx`
// (photographer profile) on purpose. Next.js's router resolves the first
// dynamic segment after `photographers/` as a single tree node, so every
// route at that position — regardless of what follows it — must declare the
// same param name, or the dev/build fails with "You cannot use different
// slug names for the same dynamic path". Here the value is actually a
// canton code, not a photographer id; it's renamed to `canton` immediately
// below the params destructure so the rest of this file reads naturally.

export const dynamic = "force-dynamic";

const SNAPSHOT_LIMIT = 12;

type Canton = (typeof CANTONS)[number];
type ShootType = (typeof SHOOT_TYPES)[number];

function isCanton(value: string): value is Canton {
  return (CANTONS as readonly string[]).includes(value);
}

function isShootType(value: string): value is ShootType {
  return (SHOOT_TYPES as readonly string[]).includes(value);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string; type: string }>;
}): Promise<Metadata> {
  const { locale, id: canton, type } = await params;

  if (!isCanton(canton) || !isShootType(type)) {
    return { title: { absolute: "Framly" } };
  }

  const [t, tSeo] = await Promise.all([
    getTranslations({ locale, namespace: "meta" }),
    getTranslations({ locale, namespace: "landingSeo" }),
  ]);
  // e.g. "Hochzeitsfotografen im Wallis" — the type-specific noun people
  // search for, with the canton's own preposition (cantonLocative).
  const h1 = tSeo(`h1.${type}`, { inCanton: cantonLocative(canton, locale) });

  const { found } = await searchDirectory({ canton, type });

  return {
    title: t("landingTitle", { h1 }),
    description: t("landingDescription", { h1 }),
    alternates: buildAlternates(locale, `/photographers/${canton}/${type}`),
    // Thin-content guard: a combo with no or a single matching photographer
    // has nothing unique to say beyond the generic template, so keep it out of
    // the index (still followable, and still fully rendered) until it has
    // enough listings to compare.
    robots: isLandingIndexable(found.length) ? undefined : NOINDEX,
  };
}

export default async function CantonShootTypeLandingPage({
  params,
}: {
  params: Promise<{ locale: string; id: string; type: string }>;
}) {
  const { locale, id: canton, type } = await params;

  if (!isCanton(canton) || !isShootType(type)) notFound();

  const [t, tShoot, tDir, { found }] = await Promise.all([
    getTranslations("landingSeo"),
    getTranslations("shoot"),
    getTranslations("directory"),
    // The directory with these two filters: same people, same order.
    searchDirectory({ canton, type }),
  ]);
  const people = await toPeople(found.slice(0, SNAPSHOT_LIMIT));

  const inCanton = cantonLocative(canton, locale);
  const h1 = t(`h1.${type}`, { inCanton });
  const directory = directoryHref({ canton, type });

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: h1,
    about: tShoot(`types.${type}`),
    ...(people.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            itemListElement: people.map((person, idx) => ({
              "@type": "ListItem",
              position: idx + 1,
              url: `/${locale}/photographers/${person.id}`,
              name: person.name,
            })),
          },
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />

      <PhotographerFinder
        people={people}
        dots={toDots(found)}
        focus={locate(null, canton).place ?? MIDDLE}
      >
        <Title>{h1}</Title>
        <p className={leadClass}>{t(`intro.${type}`, { inCanton })}</p>
        <div className="flex flex-wrap items-baseline gap-x-6 text-mute">
          <p>{tDir("count", { count: found.length })}</p>
          <TextLink href={directory} className="text-ink">
            {t("changeSearch")}
          </TextLink>
        </div>
      </PhotographerFinder>

      <Section space="near">
        {found.length === 0 ? (
          <EmptyState
            title={t("emptyTitle")}
            description={t("emptyDescription", { inCanton })}
            action={
              <div className="flex flex-wrap gap-3">
                <Link href="/photographers" className={buttonClass("primary", "lg")}>
                  {t("emptyBrowseAll")}
                </Link>
                <Link href="/register" className={buttonClass("secondary", "lg")}>
                  {t("emptyJoin")}
                </Link>
              </div>
            }
          />
        ) : (
          <Link href={directory} className={buttonClass("secondary", "lg")}>
            {t("viewAllCta", { inCanton })}
          </Link>
        )}
      </Section>
    </>
  );
}

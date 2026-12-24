import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";
import { Landing } from "@/components/landing/landing";
import type { LandingShoot } from "@/components/landing/types";
import { SkipToContent } from "@/components/skip-to-content";
import { getProfile } from "@/lib/auth";
import { formatChfAmount } from "@/lib/format";
import { safeJsonLd } from "@/lib/json-ld";
import { getLandingPhotographers } from "@/lib/landing-photographers";
import { locate } from "@/lib/locate";
import { getLandingShoots } from "@/lib/landing-shoots";
import { isNewShoot } from "@/lib/live-updates";
import { buildAlternates } from "@/lib/seo";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Where the map starts for visitors, by language: a place that feels like theirs. */
const START_PLACES: Record<string, { city: string; canton: string }> = {
  de: { city: "Chur", canton: "GR" },
  fr: { city: "Fribourg", canton: "FR" },
  en: { city: "Zürich", canton: "ZH" },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const [t, tMeta] = await Promise.all([
    getTranslations({ locale, namespace: "landing" }),
    getTranslations({ locale, namespace: "meta" }),
  ]);
  return {
    // The headline asks a question; the search title says what people look for.
    title: { absolute: tMeta("homeTitle") },
    description: t("subtitle"),
    alternates: buildAlternates(locale, "/"),
  };
}

/**
 * The first picture of the map is the largest thing on the page, but sits in
 * the stylesheet (it depends on the theme), where browsers find it late. Same
 * files and breakpoint as `.day` in landing.module.css; a visitor who chose
 * the other theme than their system's just loads one picture more.
 */
const FIRST_PICTURES = (["light", "dark"] as const).flatMap((theme) => [
  { theme, size: "l", width: "(min-width: 641px)" },
  { theme, size: "s", width: "(max-width: 640px)" },
]);

// Dynamic because of the signed-in viewer (getProfile reads cookies); the
// public lists are cached at the data layer, so visits do not hit the database.
export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, tShoot, profile, { people, types }, openShoots] = await Promise.all([
    getTranslations("landing"),
    getTranslations("shoot"),
    getProfile(),
    getLandingPhotographers(),
    getLandingShoots(),
  ]);

  const day = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : `${locale}-CH`, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const now = new Date();
  const shoots: LandingShoot[] = openShoots.map((s) => ({
    id: s.id,
    // "Andere" says nothing on its own; the client's title does.
    kind: s.type === "other" ? s.title : tShoot(`types.${s.type}`),
    city: s.location_city,
    place: s.place,
    exact: s.exact,
    when: t("shootWhen", {
      date: day.format(new Date(`${s.shoot_date}T00:00:00Z`)),
      hours: s.duration_hours,
    }),
    budget:
      s.budget_min_chf === null || s.budget_max_chf === null
        ? tShoot("budgetOpen")
        : t("budgetRange", {
            min: formatChfAmount(s.budget_min_chf),
            max: formatChfAmount(s.budget_max_chf),
          }),
    isNew: isNewShoot(s.created_at, now),
  }));

  const start = START_PLACES[locale] ?? START_PLACES.de;
  const own = profile ? locate(profile.city, profile.canton) : null;
  const startPlace = own?.place ?? locate(start.city, start.canton).place!;

  // Structured data — Organization identity + a WebSite SearchAction pointing
  // search engines at the photographers directory's own `q` filter, so a
  // sitelinks searchbox can query Framly directly.
  const photographersSearchUrl = `${SITE_URL}${getPathname({
    locale,
    href: "/photographers",
  })}?q={search_term_string}`;
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "Framly",
        url: SITE_URL,
        // Ties the official site to the official Instagram as one entity for
        // search engines (canonical handle URL, utm stripped).
        sameAs: ["https://www.instagram.com/framly.ch"],
      },
      {
        "@type": "WebSite",
        name: "Framly",
        url: SITE_URL,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: photographersSearchUrl,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <>
      {FIRST_PICTURES.map(({ theme, size, width }) => (
        <link
          key={`${theme}-${size}`}
          rel="preload"
          as="image"
          type="image/webp"
          href={`/relief/v1/${theme}-${size}/27.webp`}
          media={`${width} and (prefers-color-scheme: ${theme})`}
          fetchPriority="high"
        />
      ))}
      <SkipToContent />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <Landing
        viewer={
          profile ? (profile.role === "photographer" ? "photographer" : "client") : null
        }
        startPlace={startPlace}
        photographers={people}
        types={types}
        shoots={shoots}
      />
    </>
  );
}

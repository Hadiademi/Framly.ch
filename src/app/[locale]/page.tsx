import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { ShootCard } from "@/components/shoot-card";
import { SiteFooter } from "@/components/site-footer";
import { createPublicClient } from "@/lib/supabase/public";
import { getProfile } from "@/lib/auth";
import { shootImage } from "@/lib/shoot-image";
import { getPublicShootCoverUrlsCached } from "@/lib/shoot-cover-cached";
import { Link, getPathname } from "@/i18n/navigation";
import { unstable_cache } from "next/cache";
import { buildAlternates } from "@/lib/seo";
import { safeJsonLd } from "@/lib/json-ld";
import { SkipToContent } from "@/components/skip-to-content";
import { ContactHelp } from "@/components/contact-help";
import { PublicBrowseLinks } from "@/components/public-nav";
import { PhotographerCard } from "@/components/photographer-card";
import { CoverImage } from "@/components/ui/cover-image";
import { postShootHref } from "@/lib/post-shoot-href";
import {
  LANDING_CARDS,
  getLandingPhotographers,
  pickOfTheDay,
} from "@/lib/landing-photographers";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// The page stays dynamic for per-viewer nav (getProfile reads cookies), but the
// public "latest open shoots" list is cached at the data layer so the DB is hit
// at most once per minute globally instead of on every visit.
const getLatestOpenShoots = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("shoots")
      .select(
        "id,title,type,location_city,canton,shoot_date,duration_hours,budget_min_chf,budget_max_chf"
      )
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(6);
    return data ?? [];
  },
  ["landing-latest-shoots"],
  { revalidate: 60, tags: ["shoots:open"] }
);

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
    // The hero headline (landing.title) says what the product is for; the
    // search title adds what people search for, plus the brand.
    title: { absolute: tMeta("homeTitle") },
    description: t("subtitle"),
    alternates: buildAlternates(locale, "/"),
  };
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, tNav, tMarket, tHome, tClient, tDir, tShoot, tReview, profile] = await Promise.all([
    getTranslations("landing"),
    getTranslations("nav"),
    getTranslations("marketplace"),
    getTranslations("home"),
    getTranslations("clientHelp"),
    getTranslations("directory"),
    getTranslations("shoot"),
    getTranslations("review"),
    getProfile(),
  ]);

  const shoots = await getLatestOpenShoots();

  const ctaHref = postShootHref(profile?.role);
  // Clients and visitors get the "free" note and the contact line; a signed-in
  // photographer cannot post shoots, so neither applies.
  const showClientHelp = profile?.role !== "photographer";

  // Photographers stand in for the shoots only when none is open.
  const landingPhotographers =
    shoots.length === 0 ? await getLandingPhotographers() : [];
  // The big picture goes round everyone with a photo, one person a day.
  const heroPhotographer = pickOfTheDay(landingPhotographers, new Date());

  const featured = shoots[0] ?? null;

  // Real uploaded photos for the latest-shoots cards (open shoots are
  // anon-readable under the M1 policy, so the public landing may sign them).
  // Signed per-request — deliberately OUTSIDE any unstable_cache, so a cached
  // page can never embed an expired URL.
  const covers = await getPublicShootCoverUrlsCached(shoots.map((s) => s.id));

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
    <main className="min-h-screen bg-paper text-ink flex flex-col">
      <SkipToContent />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <header className="mx-auto w-full max-w-6xl px-6 py-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="text-base font-medium tracking-tight sm:text-lg"
          >
            Framly<span className="text-accent">.</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/pricing" className="hidden text-sm hover:underline sm:inline">
              {tNav("pricing")}
            </Link>
            {profile ? (
              <>
                <Link href="/home" className="text-sm hover:underline">
                  {tNav("home")}
                </Link>
                <span className="text-sm text-mute">{profile.display_name}</span>
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm hover:underline">
                  {tNav("login")}
                </Link>
                <Link
                  href="/register"
                  className="press bg-ink px-3 py-1.5 text-sm text-paper"
                >
                  {tNav("register")}
                </Link>
              </>
            )}
            <span className="hidden sm:inline-flex">
              <ThemeToggle />
            </span>
            <LocaleSwitcher persist={!!profile} />
          </div>
        </div>
        {/* Phones: the labels do not fit beside the sign-in buttons, so they
            get the same second row as on the other public pages. */}
        <nav className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm sm:hidden">
          <PublicBrowseLinks />
        </nav>
      </header>
      <div className="h-px bg-line" />

      <section id="main" className="mx-auto w-full max-w-6xl px-6 py-16 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="label text-mute">{t("slogan")}</p>
            <h1 className="mt-3 text-4xl font-medium tracking-tight md:text-5xl lg:text-6xl">
              {t("title")}
            </h1>
            <p className="mt-5 max-w-md text-lg text-mute">{t("subtitle")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href={ctaHref}
                className="press inline-block bg-ink px-6 py-3 text-paper"
              >
                {t("cta")}
              </Link>
              <Link
                href="/photographers"
                className="press text-sm text-mute underline underline-offset-4 hover:text-ink"
              >
                {tNav("photographers")} →
              </Link>
            </div>
            {showClientHelp && (
              <p
                data-testid="landing-free-note"
                className="mt-3 text-[13px] text-mute"
              >
                {tClient("freeNote")}
              </p>
            )}
          </div>

          {/* Featured editorial visual (desktop) — fills the frame, gives the
              hero presence instead of empty space. */}
          {featured ? (
            <Link
              href={`/shoots/${featured.id}`}
              className="press group relative hidden aspect-[4/5] overflow-hidden bg-chip lg:block"
            >
              <Image
                src={
                  covers.get(featured.id) ??
                  shootImage(featured.type, featured.id, 900, 1125)
                }
                alt={featured.title}
                fill
                sizes="(min-width: 1024px) 40vw, 0px"
                className="object-cover grayscale transition-[filter,transform] duration-500 group-hover:scale-[1.02] group-hover:grayscale-0"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-6">
                <span className="label text-white/80">{t("latestShoots")}</span>
                <p className="mt-1 text-lg font-semibold text-white">
                  {featured.title}
                </p>
              </div>
            </Link>
          ) : heroPhotographer ? (
            <Link
              href={`/photographers/${heroPhotographer.id}`}
              className="press group relative hidden aspect-[4/5] overflow-hidden bg-chip lg:block"
            >
              {/* Lazy on purpose: this frame is display:none on phones, where
                  an eager <img> would still download the full picture. */}
              <CoverImage
                src={heroPhotographer.coverUrl}
                alt={heroPhotographer.name}
                fallback={null}
                className="h-full w-full object-cover grayscale transition-[filter,transform] duration-500 group-hover:scale-[1.02] group-hover:grayscale-0"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-6">
                <span className="label text-white/80">
                  {t("photographersTitle")}
                </span>
                <p className="mt-1 text-lg font-semibold text-white">
                  {heroPhotographer.name}
                </p>
              </div>
            </Link>
          ) : (
            <div className="hidden aspect-[4/5] items-center justify-center bg-gradient-to-br from-chip to-surface lg:flex">
              <span className="text-[120px] font-semibold leading-none text-mute-2/30">
                F
              </span>
            </div>
          )}
        </div>
      </section>

      {/* How it works — three steps, stacks on mobile */}
      <section className="mx-auto w-full max-w-6xl px-6 pb-16">
        <h2 className="label text-mute">{tHome("howItWorks")}</h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="space-y-2">
              <span className="label tabular text-mute-2">
                {String(n).padStart(2, "0")}
              </span>
              <h3 className="text-lg font-semibold tracking-tight text-ink">
                {tHome(`stepClient${n}Title`)}
              </h3>
              <p className="text-[14px] leading-relaxed text-mute">
                {tHome(`stepClient${n}Desc`)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-6 py-8 sm:grid-cols-3">
          {(["trust1", "trust2", "trust3"] as const).map((k) => (
            <p key={k} className="text-[14px] leading-relaxed text-ink">
              {t(k)}
            </p>
          ))}
        </div>
      </section>

      {showClientHelp && (
        <section className="mx-auto w-full max-w-6xl px-6 py-10">
          <ContactHelp />
        </section>
      )}

      {/* For photographers — the supply side finally gets addressed on the
          landing page (until now every word above spoke to clients only,
          while recruitment sends photographers exactly here). Dark editorial
          band so the two audiences read as two chapters. */}
      <section className="bg-ink text-paper">
        <div className="mx-auto w-full max-w-6xl px-6 py-16 lg:py-20">
          <p className="label text-paper/60">{t("photogEyebrow")}</p>
          <h2 className="mt-3 max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("photogTitle")}
          </h2>
          <p className="mt-4 max-w-xl text-lg text-paper/70">
            {t("photogSubtitle")}
          </p>
          <div className="mt-10 grid gap-8 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="space-y-2 border-t border-paper/20 pt-4">
                <span className="label tabular text-paper/50">
                  {String(n).padStart(2, "0")}
                </span>
                <p className="text-[15px] leading-relaxed text-paper/90">
                  {t(`photogStep${n}`)}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-8 text-[14px] font-medium text-accent">
            {t("photogCommission")}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Link
              href="/register"
              data-testid="landing-photog-cta"
              className="press inline-block bg-paper px-5 py-3 label text-ink"
            >
              {t("photogCta")}
            </Link>
            <Link
              href="/pricing"
              className="label press text-paper/70 hover:text-paper"
            >
              {t("photogPricing")} →
            </Link>
          </div>
        </div>
      </section>

      {shoots.length > 0 ? (
        <section className="mx-auto w-full max-w-6xl px-6 py-16 pb-20">
          <div className="flex items-center justify-between gap-4">
            <h2 className="label text-mute">{t("latestShoots")}</h2>
            <Link
              href="/shoots"
              className="label press text-mute hover:text-ink"
            >
              {tMarket("browseAll")} →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shoots.map((s) => (
              <Link key={s.id} href={`/shoots/${s.id}`} className="press block">
                <ShootCard shoot={s} coverUrl={covers.get(s.id)} />
              </Link>
            ))}
          </div>
        </section>
      ) : landingPhotographers.length > 0 ? (
        <section className="mx-auto w-full max-w-6xl px-6 py-16 pb-20">
          <div className="flex items-center justify-between gap-4">
            <h2 className="label text-mute">{t("photographersTitle")}</h2>
            <Link
              href="/photographers"
              className="label press text-mute hover:text-ink"
            >
              {t("photographersCta")} →
            </Link>
          </div>
          <div className="mt-4 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {landingPhotographers.slice(0, LANDING_CARDS).map((x, i) => (
              // Full-width cards on phones: three are enough there.
              <div key={x.id} className={i >= 3 ? "hidden sm:block" : undefined}>
                <PhotographerCard
                  verifiedLabel={tDir("verified")}
                  newLabel={tReview("newBadge")}
                  topPartnerLabel={tDir("topPartner")}
                  data={{
                    id: x.id,
                    name: x.name,
                    city: x.city,
                    canton: x.canton,
                    avatarUrl: x.avatarUrl,
                    coverUrl: x.coverUrl,
                    verified: x.verified,
                    isTopPartner: x.isTopPartner,
                    disciplineLabels: x.disciplines.map((d) =>
                      tShoot(`disciplines.${d}`)
                    ),
                    specialtyLabels: x.specialties.map((s) =>
                      tShoot(`types.${s}`)
                    ),
                    rating: x.rating,
                    hourlyRate: x.hourlyRate,
                    memberSinceYear: x.memberSinceYear,
                  }}
                />
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="mx-auto w-full max-w-6xl px-6 py-16 pb-20">
          <div className="flex items-center justify-between gap-4">
            <h2 className="label text-mute">{t("latestShoots")}</h2>
            <Link
              href="/shoots"
              className="label press text-mute hover:text-ink"
            >
              {tMarket("browseAll")} →
            </Link>
          </div>
          <p className="mt-4 text-[15px] text-mute">{t("noShoots")}</p>
        </section>
      )}

      <SiteFooter />
    </main>
  );
}

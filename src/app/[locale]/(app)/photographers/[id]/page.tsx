import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import {
  InvitePhotographerButton,
  OtherShoots,
} from "@/components/invite-photographer-button";
import { ReliefCrop } from "@/components/kit/map";
import {
  Heading,
  leadClass,
  linkClass,
  Section,
  TextLink,
  Title,
  Verified,
} from "@/components/kit/text";
import { rateText, ratingText, reliefText } from "@/components/kit/words";
import { PortfolioGrid } from "@/components/portfolio-grid";
import { ProfileLinkList } from "@/components/profile-links";
import { RecordProfileView } from "@/components/record-profile-view";
import { ReportButton } from "@/components/report-button";
import { SaveButton } from "@/components/save-button";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { getProfile } from "@/lib/auth";
import { cantonName } from "@/lib/canton-names";
import { formatChfAmount, regionTag } from "@/lib/format";
import { safeJsonLd } from "@/lib/json-ld";
import { kmBetween, locate } from "@/lib/locate";
import { buildAlternates } from "@/lib/seo";
import { NOINDEX, isProfileIndexable } from "@/lib/seo-indexing";
import { atPlace } from "@/lib/swiss-places";
import { isListedPhotographer } from "@/lib/unlisted-photographers";
import { CANTONS } from "@/lib/validation/photographer";
import { getPublicProfile, getShootChoices, isFavorite } from "./data";
import { Reviews } from "./reviews";
import s from "./profile.module.css";

export const dynamic = "force-dynamic";

/** Longer names would break the button into two lines on a phone. */
const LONGEST_NAME = 28;

const ROLE_LABEL: Record<string, string> = {
  de: "Fotograf:in",
  fr: "Photographe",
  en: "Photographer",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const profile = await getPublicProfile(id);
  const alternates = buildAlternates(locale, `/photographers/${id}`);
  if (!profile || profile.suspended) return { alternates, robots: NOINDEX };

  const where = profile.city ? ` ${atPlace(profile.city, locale)}` : "";
  return {
    title: profile.name,
    description: `${profile.name}, ${ROLE_LABEL[locale] ?? ROLE_LABEL.de}${where}`,
    alternates,
    // An empty profile stays reachable but out of search results until the
    // photographer adds a text or a photo. Unlisted accounts never appear there.
    robots:
      isListedPhotographer(id) && isProfileIndexable(profile) ? undefined : NOINDEX,
  };
}

export default async function PhotographerProfilePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { id, locale } = await params;
  const [profile, viewer] = await Promise.all([getPublicProfile(id), getProfile()]);
  const own = viewer?.id === id;
  // Suspended: gone for everyone but themselves and the people who decide.
  if (!profile || (profile.suspended && !own && !viewer?.is_admin)) notFound();

  const [saved, shoots, t, tKit, tShoot, tReport, tDirectory] = await Promise.all([
    viewer && !own ? isFavorite(viewer.id, id) : false,
    viewer?.role === "client" ? getShootChoices(viewer.id, profile) : [],
    getTranslations("publicProfile"),
    getTranslations("kit"),
    getTranslations("shoot"),
    getTranslations("report"),
    getTranslations("directory"),
  ]);
  // A client looks at this page with a shoot in mind.
  const shoot = shoots.at(0);

  const home = locate(profile.city, profile.canton);
  const canton = profile.canton ? cantonName(profile.canton, locale) : null;
  const km = shoot ? kmBetween(home, locate(shoot.city, shoot.canton)) : null;
  const town = [...new Set([profile.city, canton])].filter(Boolean).join(", ");
  const where =
    own || !shoot || !profile.city || km === null
      ? town
      : km < 2
        ? t("close", { city: profile.city })
        : t("away", { city: profile.city, km, place: shoot.city });

  const inWords = (list: string[]) =>
    new Intl.ListFormat(regionTag(locale), { type: "conjunction" }).format(list);
  const types = profile.types.map((type, i) => {
    const name = tShoot(`types.${type}`);
    // "Mariage et portrait"; German nouns keep their capital.
    return i === 0 || locale === "de" ? name : name.toLowerCase();
  });
  const media = profile.disciplines.length > 1
    ? t("photoAndVideo")
    : profile.disciplines[0]
      ? t(profile.disciplines[0] === "video" ? "onlyVideo" : "onlyPhoto")
      : null;
  const price = profile.hourlyRate
    ? t("priceFrom", { amount: formatChfAmount(profile.hourlyRate) })
    : t("priceOpen");
  const coverage =
    profile.coverage.length === CANTONS.length
      ? t("everywhere")
      : profile.coverage.length > 0
        ? inWords(profile.coverage.map((code) => cantonName(code, locale)))
        : profile.city && t("around", { place: profile.city });

  // The order form asks them as soon as the order is online.
  const newShootHref = `/shoots/new?fuer=${id}`;
  // The client components below get only what they show.
  const photographer = { id, name: profile.name };
  let action: ReactNode = null;
  if (own) {
    action = (
      <Link href="/profile" className={buttonClass("secondary", "lg")}>
        {t("edit")}
      </Link>
    );
  } else if (shoot) {
    action = <InvitePhotographerButton photographer={photographer} shoot={shoot} />;
  } else if (viewer?.role !== "photographer") {
    // Visitors go straight to the order form and sign up at its end.
    action = (
      <Link
        href={newShootHref}
        data-testid="profile-post-shoot"
        className={buttonClass("primary", "lg")}
      >
        {profile.name.length > LONGEST_NAME ? t("inviteShort") : t("ask", { name: profile.name })}
      </Link>
    );
  }

  // Structured data: helps photographers surface in search.
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    jobTitle: "Photographer",
    ...(profile.city
      ? {
          address: {
            "@type": "PostalAddress",
            addressLocality: profile.city,
            addressRegion: profile.canton ?? undefined,
            addressCountry: "CH",
          },
        }
      : {}),
    ...(profile.rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: profile.rating.avg,
            reviewCount: profile.rating.count,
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
      {own ? null : <RecordProfileView photographerId={id} />}

      <Section space="top">
        <div className={s.head}>
          <Title second={own ? t("ownView") : where}>{profile.name}</Title>
          <div className={s.actions}>
            {action}
            {viewer && !own ? <SaveButton photographerId={id} initialSaved={saved} /> : null}
          </div>
        </div>
        <div className={s.under}>
          <div className={s.trust}>
            {profile.hourlyRate ? (
              <span className="text-ink">{rateText(tKit, profile.hourlyRate)}</span>
            ) : null}
            {profile.verified ? <Verified>{tKit("verified")}</Verified> : null}
            {profile.topPartner ? <span>{tDirectory("topPartner")}</span> : null}
            {profile.rating.count > 0 ? (
              <a href="#reviews" className={linkClass}>
                {ratingText(tKit, profile.rating.avg)}
              </a>
            ) : null}
            {profile.completedShoots > 0 ? (
              <span>{t("completed", { count: profile.completedShoots })}</span>
            ) : null}
            <span>{t("since", { year: profile.since })}</span>
          </div>
          {shoots.length > 1 ? (
            <OtherShoots photographer={photographer} shoots={shoots} newShootHref={newShootHref} />
          ) : shoot && !own ? (
            <TextLink href={newShootHref}>{t("newShoot")}</TextLink>
          ) : null}
        </div>
        {profile.photos.length > 0 ? (
          <div className={s.photos}>
            <PortfolioGrid photos={profile.photos} name={profile.name} />
          </div>
        ) : (
          <div className={s.noPhotos}>
            <Heading second={own ? t("noPhotosOwn") : t("noPhotosHint")}>{t("noPhotos")}</Heading>
            {own ? <TextLink href="/profile">{t("addPhotos")}</TextLink> : null}
          </div>
        )}
      </Section>

      {profile.bio || profile.avatarUrl || profile.links.length > 0 ? (
        <Section className={`${s.three} ${s.who}`}>
          <div className="flex flex-col items-start gap-5">
            <Heading>{t("who")}</Heading>
            {profile.avatarUrl ? (
              <Avatar name={profile.name} src={profile.avatarUrl} size={120} />
            ) : null}
          </div>
          <div className={s.words}>
            {profile.bio ? (
              <p className={`${leadClass} whitespace-pre-line pb-2 [overflow-wrap:anywhere]`}>
                {profile.bio}
              </p>
            ) : null}
            <ProfileLinkList links={profile.links} />
          </div>
        </Section>
      ) : null}

      <Section className={s.three}>
        <div>
          <Heading className="pb-[18px]">{t("what")}</Heading>
          {types.length > 0 ? (
            <p className={`${leadClass} pb-3`}>{inWords(types)}.</p>
          ) : null}
          <p className="text-mute">{[media, price, t("offerFirst")].filter(Boolean).join(" ")}</p>
        </div>
        <div>
          <Heading className="pb-[18px]">{t("where")}</Heading>
          <div className={s.relief}>
            <ReliefCrop
              place={home.place}
              label={home.place ? reliefText(tKit, profile.city ?? canton ?? "") : undefined}
              zoom={1700}
            />
          </div>
          {coverage ? <p className="text-mute">{coverage}</p> : null}
        </div>
        <div>
          <Heading className="pb-[18px]">{t("when")}</Heading>
          <AvailabilityCalendar busyDates={profile.busyDates} shootDate={shoot?.date} />
        </div>
      </Section>

      <Reviews profile={profile} canReport={Boolean(viewer)} />

      {own ? null : (
        <Section space="near">
          {viewer ? (
            <ReportButton targetType="profile" targetId={id} />
          ) : (
            // Reports need an account; everyone else can write to us.
            <TextLink href="/contact" className="text-mute">
              {tReport("open.profile")}
            </TextLink>
          )}
        </Section>
      )}
    </>
  );
}

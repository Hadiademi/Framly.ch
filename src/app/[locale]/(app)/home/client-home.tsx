import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ClientShootRow } from "@/components/client-shoot-row";
import { MapDot, MapTag, MIDDLE, spreadDots, SwissMap } from "@/components/kit/map";
import { Caption, PhotoStrip, priceClass } from "@/components/kit/photos";
import { Rows } from "@/components/kit/rows";
import {
  actionsClass,
  Heading,
  HeadRow,
  Section,
  TextLink,
  Title,
  Verified,
} from "@/components/kit/text";
import { rateText, whenText, whereText } from "@/components/kit/words";
import { PersonPicture, personFigureProps } from "@/components/person-figure";
import { buttonClass } from "@/components/ui/button";
import type { getProfile } from "@/lib/auth";
import { zurichDateString } from "@/lib/billing/zurich";
import { getClientShoots, type ClientShoot } from "@/lib/client-shoots";
import { formatCHF, formatLongDate } from "@/lib/format";
import { locate } from "@/lib/locate";
import {
  nearbyPhotographers,
  photographerPlaces,
  reachedPhotographers,
} from "@/lib/nearby-photographers";
import { loadOffers, type Offer } from "@/lib/shoot-offers";
import { isOver, mostUrgent } from "@/lib/shoot-stage";
import { atPlace } from "@/lib/swiss-places";
import { whenWords } from "@/lib/when";
import s from "./client-home.module.css";

type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

const OFFERS_SHOWN = 3;
const SHOOTS_SHOWN = 4;
/** Everything within this many km is "around" a place. */
const AROUND_KM = 60;
/** Somebody who has not rated by then does not want to be asked again. */
const ASK_FOR_REVIEW_DAYS = 60;

type Dot = { id: string; place: { x: number; y: number } | null };

/**
 * The client's start page. Its top speaks about one thing only: the shoot
 * that needs them most, or, when none does, the next one.
 */
export async function ClientHome({ profile }: { profile: Profile }) {
  const [t, tShoots, shoots] = await Promise.all([
    getTranslations("home.client"),
    getTranslations("myShoots"),
    getClientShoots(profile.id),
  ]);
  const askSince = zurichDateString(
    new Date(new Date().getTime() - ASK_FOR_REVIEW_DAYS * 86_400_000)
  );
  const first = mostUrgent(
    shoots.filter((x) => x.stage !== "review" || x.shoot_date >= askSince)
  );
  const offers = first?.stage === "offers" ? (await loadOffers(first)).offers : [];

  const running = shoots.filter((x) => x !== first && !isOver(x.stage));
  // With nothing else going on, what there has been so far.
  const others = (running.length > 0 ? running : shoots.filter((x) => x !== first)).slice(
    0,
    SHOOTS_SHOWN
  );
  const name = profile.display_name?.trim().split(/\s+/)[0] ?? "";

  return (
    <>
      <Top first={first} offers={offers} isNew={shoots.length === 0} greeting={t("greeting", { name })} />
      {offers.length > 0 && first ? <OfferStrip shoot={first} offers={offers} /> : null}

      {others.length > 0 ? (
        <Section>
          <HeadRow>
            <Heading>{running.length > 0 ? t("running") : tShoots("past")}</Heading>
            <TextLink href="/my-shoots">{t("all")}</TextLink>
          </HeadRow>
          <Rows>
            {others.map((shoot) => (
              <ClientShootRow key={shoot.id} shoot={shoot} />
            ))}
          </Rows>
        </Section>
      ) : null}

      <People profile={profile} first={first} offers={offers} />
    </>
  );
}

async function Top({
  first,
  offers,
  isNew,
  greeting,
}: {
  first: ClientShoot | null;
  offers: Offer[];
  /** They have never posted a shoot. */
  isNew: boolean;
  greeting: string;
}) {
  const [t, tDetail, tDirectory, words, dots] = await Promise.all([
    getTranslations("home.client"),
    getTranslations("shootDetail"),
    getTranslations("directory"),
    first ? shootWords(first, offers) : nextWords(isNew),
    dotsFor(first, offers),
  ]);
  const place = first?.location.place ?? null;

  return (
    <Section space="none">
      <div className={s.top}>
        <SwissMap
          focus={place ?? MIDDLE}
          height={270}
          label={first ? t("map") : tDirectory("mapLabel")}
          className={s.map}
        >
          {spreadDots(place ? [{ id: "here", place }, ...dots] : dots).map((dot) => (
            <MapDot key={dot.id} place={dot.place} kind={dot.id === "here" ? "here" : "other"} />
          ))}
          {place && first ? <MapTag place={place}>{first.title}</MapTag> : null}
        </SwissMap>
        <div className={s.words}>
          <Title second={words.second}>{greeting}</Title>
          {words.text ? <p>{words.text}</p> : null}
          <div className={actionsClass}>
            <Link href={words.href} className={buttonClass("primary", "lg")}>
              {words.action}
            </Link>
            {words.more}
            {/* The next shoot is always one tap away; wider screens have it in the header. */}
            {words.href === "/shoots/new" ? null : (
              <span className="min-[1181px]:hidden">
                <TextLink href="/shoots/new" data-testid="home-create">
                  {tDetail("newShoot")}
                </TextLink>
              </span>
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}

type Words = {
  second: string;
  text?: string;
  href: string;
  action: string;
  /** A second, quieter way on. */
  more?: ReactNode;
};

/** Nothing is waiting: the next shoot, or the very first one. */
async function nextWords(isNew: boolean): Promise<Words> {
  const [t, tShoots] = await Promise.all([
    getTranslations("home.client"),
    getTranslations("myShoots"),
  ]);
  return {
    second: isNew ? tShoots("emptySecond") : t("next"),
    text: isNew ? tShoots("emptyText") : undefined,
    href: "/shoots/new",
    action: tShoots("create"),
  };
}

/** What there is to say about the shoot that comes first, and what to do about it. */
async function shootWords(shoot: ClientShoot, offers: Offer[]): Promise<Words> {
  const [t, tShoots, tKit, locale] = await Promise.all([
    getTranslations("home.client"),
    getTranslations("myShoots"),
    getTranslations("kit"),
    getLocale(),
  ]);
  const now = new Date();
  const page = `/shoots/${shoot.id}`;
  const { title, booked, conversation } = shoot;
  const date = formatLongDate(shoot.shoot_date, locale);
  const open = <TextLink href={page}>{t("open")}</TextLink>;

  switch (shoot.stage) {
    case "offers": {
      const [newest] = offers;
      const sent = newest ? whenWords(newest.createdAt, now, locale) : null;
      const online = t("online", {
        at: atPlace(shoot.location_city, locale),
        ...whenWords(shoot.created_at, now, locale),
      });
      const received = !sent
        ? ""
        : offers.length === 1 && newest?.person
          ? t("oneOffer", { name: newest.person.name, ...sent })
          : t("offers", { count: offers.length, ...sent });
      return {
        second: t("offersFor", { count: shoot.offers, type: shoot.type }),
        text: `${online} ${received}`.trim(),
        href: page,
        action: tShoots("compare", { count: shoot.offers }),
      };
    }
    case "finish":
      return {
        second: t("finish"),
        text: t("finishText", { title, date }),
        href: page,
        action: tShoots("complete"),
        more: conversation ? (
          <TextLink href={`/messages/${conversation.id}`}>{tShoots("write")}</TextLink>
        ) : null,
      };
    case "booked":
      return {
        second: booked ? t("booked", { name: booked.name }) : t("bookedSomeone"),
        text: t("bookedText", { title, when: whenText(tKit, locale, shoot) }),
        href: conversation ? `/messages/${conversation.id}` : page,
        action: !conversation
          ? t("open")
          : conversation.unread > 0
            ? tShoots("unread", { count: conversation.unread })
            : tShoots("write"),
        more: conversation ? open : null,
      };
    case "waiting":
      return {
        second: t("waiting"),
        text: t("waitingText", {
          title,
          invited: shoot.invited,
          ...whenWords(shoot.created_at, now, locale),
        }),
        href: `${page}#einladen`,
        action: tShoots("invite"),
        more: open,
      };
    case "expired":
      return {
        second: t("expired"),
        text: t("expiredText", { title, date }),
        href: `${page}/edit`,
        action: tShoots("changeDate"),
        more: open,
      };
    case "blocked":
      return {
        second: t("blocked"),
        text: t("blockedText", { title }),
        href: page,
        action: t("open"),
      };
    case "review":
      return {
        second: booked ? t("review", { name: booked.name }) : t("reviewSomeone"),
        text: t("reviewText", { title }),
        href: page,
        action: tShoots("review"),
      };
    default:
      return nextWords(false);
  }
}

/** Who the dots on the map are: always the people the words speak about. */
async function dotsFor(first: ClientShoot | null, offers: Offer[]): Promise<Dot[]> {
  if (!first) return photographerPlaces();
  if (first.stage === "offers") {
    return offers.map((o) => ({ id: o.id, place: o.person?.place ?? null }));
  }
  if (first.stage === "waiting") {
    const reached = await reachedPhotographers(first);
    return reached.map((p) => ({ id: p.profile_id, place: p.location.place }));
  }
  return first.booked ? [{ id: "booked", place: first.booked.place }] : [];
}

/** The newest offers, each with its photographer's own work. */
async function OfferStrip({ shoot, offers }: { shoot: ClientShoot; offers: Offer[] }) {
  const tKit = await getTranslations("kit");
  const shown = offers.flatMap((o) => (o.person ? [{ ...o, person: o.person }] : [])).slice(0, OFFERS_SHOWN);
  if (shown.length === 0) return null;
  return (
    <Section space="none" className="pt-9">
      <PhotoStrip>
        {shown.map(({ id, person, amountChf }) => (
          <Link key={id} href={`/shoots/${shoot.id}`} {...personFigureProps(person)}>
            <PersonPicture person={person} sizes="(max-width: 999px) 84vw, 50vw" />
            <Caption
              who={person.name}
              beside={person.verified ? <Verified>{tKit("verified")}</Verified> : null}
              left={whereText(tKit, person.city, person.km)}
              right={<span className={priceClass}>{formatCHF(amountChf)}</span>}
            />
          </Link>
        ))}
        {shown.length < OFFERS_SHOWN ? (
          <span
            aria-hidden="true"
            className={s.rest}
            style={{ "--ratio": shown.length === 1 ? 2.6 : 1.3 } as React.CSSProperties}
          />
        ) : null}
      </PhotoStrip>
    </Section>
  );
}

/** Photographers near the shoot, or near the client while there is none. */
async function People({
  profile,
  first,
  offers,
}: {
  profile: Profile;
  first: ClientShoot | null;
  offers: Offer[];
}) {
  const from = first?.location ?? locate(profile.city, profile.canton);
  const [t, tKit, tDirectory, people] = await Promise.all([
    getTranslations("home.client"),
    getTranslations("kit"),
    getTranslations("directory"),
    nearbyPhotographers({
      from,
      canton: first?.canton ?? profile.canton,
      type: first?.type,
      // Whoever has sent an offer stands above already.
      without: offers.flatMap((o) => (o.person ? [o.person.id] : [])),
      partnersFirst: true,
      limit: 3,
    }),
  ]);
  if (people.length === 0) return null;
  const around = from.exact && people.every((p) => p.km !== null && p.km <= AROUND_KM);

  return (
    <Section>
      <HeadRow>
        <Heading
          second={around && from.place ? t("around", { place: from.place.name }) : undefined}
        >
          {t("people")}
        </Heading>
        <TextLink href="/photographers">{t("allPeople")}</TextLink>
      </HeadRow>
      <PhotoStrip>
        {people.map((person) => (
          <Link
            key={person.id}
            href={`/photographers/${person.id}`}
            {...personFigureProps(person)}
          >
            <PersonPicture person={person} sizes="(max-width: 999px) 84vw, 50vw" />
            <Caption
              who={person.name}
              beside={person.verified ? <Verified>{tKit("verified")}</Verified> : null}
              left={whereText(tKit, person.city, person.km)}
              right={rateText(tKit, person.hourlyRate)}
            />
            {person.topPartner ? (
              <span className="block text-[15px] leading-[22px] text-mute lg:text-[16px] lg:leading-6">
                {tDirectory("topPartner")}
              </span>
            ) : null}
          </Link>
        ))}
      </PhotoStrip>
    </Section>
  );
}

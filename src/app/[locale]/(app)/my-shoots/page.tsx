import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { ClientShootRow } from "@/components/client-shoot-row";
import { wordClass, wordsClass } from "@/components/kit/choice";
import { MapDot, MIDDLE, spreadDots, SwissMap } from "@/components/kit/map";
import { Rows } from "@/components/kit/rows";
import { ShootPicture } from "@/components/kit/shoot-picture";
import { Heading, HeadRow, linkClass, Section, Title } from "@/components/kit/text";
import { budgetText, whenText } from "@/components/kit/words";
import { buttonClass } from "@/components/ui/button";
import { getProfile } from "@/lib/auth";
import { getClientShoots, type ClientShoot } from "@/lib/client-shoots";
import { photographerPlaces } from "@/lib/nearby-photographers";
import { NOINDEX } from "@/lib/seo-indexing";
import { isOver, mostUrgent, waitsForClient } from "@/lib/shoot-stage";
import { SHOOT_TYPES } from "@/lib/validation/photographer";
import s from "./my-shoots.module.css";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

/** Further back the past ones are folded away. */
const PAST_SHOWN = 6;

export default async function MyShootsPage() {
  const [profile, locale] = await Promise.all([getProfile(), getLocale()]);

  if (!profile) {
    redirect({ href: "/login", locale });
    return null;
  }
  if (profile.role !== "client") {
    redirect({ href: "/home", locale });
    return null;
  }

  const [t, shoots] = await Promise.all([
    getTranslations("myShoots"),
    getClientShoots(profile.id),
  ]);
  if (shoots.length === 0) return <NoShoots />;

  const waiting = shoots.filter((x) => waitsForClient(x.stage));
  const first = mostUrgent(waiting);
  const running = shoots.filter((x) => x !== first && !isOver(x.stage));
  const past = shoots
    .filter((x) => isOver(x.stage))
    .sort((a, b) => b.shoot_date.localeCompare(a.shoot_date));
  const rows = (list: readonly ClientShoot[]) =>
    list.map((shoot) => <ClientShootRow key={shoot.id} shoot={shoot} />);

  return (
    <div data-testid="my-shoots-list">
      <Section space="top">
        <div className={s.head}>
          <HeadRow align="end">
            <Title second={t("waiting", { count: waiting.length })}>{t("title")}</Title>
            <Link
              href="/shoots/new"
              data-testid="my-shoots-create"
              className={buttonClass("primary", "lg")}
            >
              {t("create")}
            </Link>
          </HeadRow>
        </div>
      </Section>

      {first ? <Waiting shoot={first} /> : null}

      {running.length > 0 ? (
        <Section space={first ? "gap" : "none"}>
          <Heading className="pb-[22px]">{t("running")}</Heading>
          <Rows>{rows(running)}</Rows>
        </Section>
      ) : null}

      {past.length > 0 ? (
        <Section space={first || running.length > 0 ? "gap" : "none"}>
          <Heading className="pb-[22px]">{t("past")}</Heading>
          <Rows>{rows(past.slice(0, PAST_SHOWN))}</Rows>
          {past.length > PAST_SHOWN ? (
            <details>
              <summary className={`${linkClass} mt-3 cursor-pointer list-none`}>
                {t("older", { count: past.length - PAST_SHOWN })}
              </summary>
              <div className="pt-3">
                <Rows>{rows(past.slice(PAST_SHOWN))}</Rows>
              </div>
            </details>
          ) : null}
        </Section>
      ) : null}
    </div>
  );
}

/** The shoot that goes no further without the client. */
async function Waiting({ shoot }: { shoot: ClientShoot }) {
  const [t, tKit, locale] = await Promise.all([
    getTranslations("myShoots"),
    getTranslations("kit"),
    getLocale(),
  ]);
  const { stage, booked } = shoot;
  const page = `/shoots/${shoot.id}`;
  return (
    <Section space="none">
      <article className={s.waiting} data-testid={`my-shoot-${shoot.id}`}>
        {/* The heading and the button lead there too. */}
        <Link href={page} className={s.picture} tabIndex={-1} aria-hidden="true">
          <ShootPicture
            url={shoot.cover}
            place={shoot.location.place}
            sizes="(max-width: 999px) 100vw, 62vw"
            zoom={2100}
            large
          />
        </Link>
        <div className={s.next}>
          <Heading
            second={
              stage === "offers"
                ? t("offers", { count: shoot.offers })
                : stage === "expired"
                  ? t("expired")
                  : booked
                    ? t("bookedWith", { name: booked.name })
                    : t("booked")
            }
          >
            <Link href={page} className="hover:underline">
              {shoot.title}
            </Link>
          </Heading>
          <p className="text-mute">
            {whenText(tKit, locale, shoot)}, {tKit("hours", { hours: shoot.duration_hours })}
            <br />
            {stage === "finish"
              ? shoot.location_city
              : budgetText(tKit, shoot.budget_min_chf, shoot.budget_max_chf)}
          </p>
          <Link
            href={stage === "expired" ? `${page}/edit` : page}
            className={buttonClass("primary", "lg")}
          >
            {stage === "offers"
              ? t("compare", { count: shoot.offers })
              : t(stage === "expired" ? "changeDate" : "complete")}
          </Link>
        </div>
      </article>
    </Section>
  );
}

/** Before the first shoot: what it could be. Each word starts the form with it. */
async function NoShoots() {
  const [t, tForm, tLanding, tShoot, tDirectory, people] = await Promise.all([
    getTranslations("myShoots"),
    getTranslations("createShoot"),
    getTranslations("landing"),
    getTranslations("shoot"),
    getTranslations("directory"),
    photographerPlaces(),
  ]);
  return (
    <Section space="top">
      <div className={s.empty}>
        <div>
          <Title second={t("emptySecond")}>{t("empty")}</Title>
          <nav className={wordsClass} aria-label={tLanding("typesLabel")}>
            {SHOOT_TYPES.map((type) => (
              <Link key={type} href={`/shoots/new?art=${type}`} className={wordClass}>
                {type === "other" ? tForm("otherType") : tShoot(`types.${type}`)}
              </Link>
            ))}
          </nav>
        </div>
        <div className={s.beside}>
          <SwissMap focus={MIDDLE} label={tDirectory("mapLabel")}>
            {spreadDots(people).map((person) => (
              <MapDot key={person.id} place={person.place} />
            ))}
          </SwissMap>
          <p>{t("emptyText")}</p>
        </div>
      </div>
    </Section>
  );
}

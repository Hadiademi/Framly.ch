import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { ReliefCrop } from "@/components/kit/map";
import { Fact, Facts } from "@/components/kit/rows";
import { Steps, type StepState } from "@/components/kit/steps";
import { Heading, Section, Title } from "@/components/kit/text";
import { Avatar } from "@/components/ui/avatar";
import { budgetText, reliefText, whenText } from "@/components/kit/words";
import { formatDayMonth, formatLongDate, zurichDayKey } from "@/lib/format";
import type { ShootDetail } from "./data";
import { RefPhotos } from "./ref-photos";
import s from "./shoot.module.css";

/** Used by more than one view of the page. */

const words = async () =>
  Promise.all([getTranslations("shootDetail"), getTranslations("kit"), getTranslations("shoot"), getLocale()]);

/** What the client asked for, the place on the map and their photos. */
export async function About({
  shoot,
  children,
}: {
  shoot: ShootDetail;
  /** What can be done about it, under the text. */
  children?: ReactNode;
}) {
  const [t, tKit, tShoot, locale] = await words();
  return (
    <Section>
      <div className={s.about}>
        <div>
          <Heading>{t("about")}</Heading>
          <p className={s.text}>{shoot.brief}</p>
          {children}
        </div>
        <div>
          <div className={s.aboutRelief}>
            <ReliefCrop
              place={shoot.location.place}
              label={reliefText(tKit, shoot.location_city)}
              zoom={1900}
              large
            />
          </div>
          <p className="text-mute">
            {[
              [shoot.location_postcode, shoot.location_city].filter(Boolean).join(" "),
              whenText(tKit, locale, shoot),
              tKit("hours", { hours: shoot.duration_hours }),
              budgetText(tKit, shoot.budget_min_chf, shoot.budget_max_chf),
            ].join(", ")}
            <br />
            {tShoot(`types.${shoot.type}`)}, {tShoot(`disciplines.${shoot.discipline}`)}
          </p>
        </div>
      </div>
      {shoot.refs.length > 0 ? (
        <div className="pt-12">
          <RefPhotos photos={shoot.refs} />
        </div>
      ) : null}
    </Section>
  );
}

/** Who posted the shoot, with their portrait if they have one. */
export function ClientName({
  client,
  children,
}: {
  client: NonNullable<ShootDetail["client"]>;
  children: ReactNode;
}) {
  if (!client.portrait) return children;
  return (
    <span className="inline-flex items-center gap-3">
      <Avatar name="" src={client.portrait} size={36} />
      {children}
    </span>
  );
}

/** The night top for everybody but the client: the brief beside its place. */
export async function Brief({ shoot, second }: { shoot: ShootDetail; second: string }) {
  const [t, tKit, tShoot, locale] = await words();
  return (
    <>
      <div data-night="top">
        <Section space="top">
          <div className={s.brief}>
            <div className={s.briefWords}>
              <Title second={second}>{shoot.title}</Title>
              <p className={s.text}>{shoot.brief}</p>
              <Facts>
                <Fact label={t("when")}>
                  {whenText(tKit, locale, shoot)},{" "}
                  {tKit("hours", { hours: shoot.duration_hours })}
                </Fact>
                <Fact label={t("where")}>
                  {[shoot.location_postcode, shoot.location_city].filter(Boolean).join(" ")},{" "}
                  {shoot.canton}
                </Fact>
                <Fact label={t("budget")}>
                  {budgetText(tKit, shoot.budget_min_chf, shoot.budget_max_chf)}
                </Fact>
                <Fact label={t("what")}>
                  {tShoot(`types.${shoot.type}`)}, {tShoot(`disciplines.${shoot.discipline}`)}
                </Fact>
                {shoot.client ? (
                  <Fact label={t("from")}>
                    <ClientName client={shoot.client}>
                      {t("clientSince", {
                        name: shoot.client.name,
                        year: String(shoot.client.since),
                      })}
                    </ClientName>
                  </Fact>
                ) : null}
              </Facts>
            </div>
            <div className={s.briefRelief}>
              <ReliefCrop
                place={shoot.location.place}
                label={reliefText(tKit, shoot.location_city)}
                zoom={2300}
                large
              />
            </div>
          </div>
        </Section>
      </div>
      {shoot.refs.length > 0 ? (
        <Section space="near">
          <Heading className="pb-7">{t("photos")}</Heading>
          <RefPhotos photos={shoot.refs} />
        </Section>
      ) : null}
    </>
  );
}

/**
 * Where the shoot stands. `sentAt` turns it round for the photographer who
 * sent an offer: their way starts with it.
 */
export async function ShootSteps({
  shoot,
  offers = 0,
  sentAt,
}: {
  shoot: ShootDetail;
  /** Offers waiting for the client. */
  offers?: number;
  sentAt?: string;
}) {
  const [t, , , locale] = await words();
  const { status } = shoot;
  // The step that is on now; everything before it is done.
  const now =
    status === "completed"
      ? shoot.review
        ? 5
        : 4
      : status === "assigned"
        ? shoot.shoot_date <= shoot.today
          ? 3
          : 2
        : 1;
  const state = (i: number): StepState => (i < now ? "done" : i === now ? "now" : "next");
  const date = formatDayMonth(zurichDayKey(sentAt ?? shoot.created_at), locale);
  const texts = [
    t(sentAt ? "steps.sent" : "steps.online", { date }),
    sentAt ? t("steps.decision") : t(offers > 0 || now > 1 ? "steps.compare" : "steps.wait"),
    t("steps.booked"),
    t(shoot.type === "wedding" ? "steps.wedding" : "steps.shoot", {
      date: formatLongDate(shoot.shoot_date, locale),
    }),
    // Rating is the client's to do; the photographer only sees that it happened.
    ...(shoot.review
      ? [t("steps.rated")]
      : status === "completed" && !sentAt
        ? [t("steps.rate")]
        : []),
  ];
  return (
    <Section>
      <Steps
        label={t("steps.label")}
        testId="shoot-stepper"
        steps={texts.map((text, i) => ({ key: String(i), text, state: state(i) }))}
      />
    </Section>
  );
}

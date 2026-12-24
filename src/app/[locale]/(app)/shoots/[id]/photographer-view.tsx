import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ContactReveal } from "@/components/contact-reveal";
import { DisputePanel } from "@/components/dispute-panel";
import { Fact, Facts } from "@/components/kit/rows";
import { RatingDots } from "@/components/kit/steps";
import { actionsClass, Heading, Section, TextLink } from "@/components/kit/text";
import { ratingText, whenText } from "@/components/kit/words";
import { ReportButton } from "@/components/report-button";
import { buttonClass } from "@/components/ui/button";
import { ShowMomentOnce } from "@/components/ui/moment";
import { photographerNeedsOnboarding, type getProfile } from "@/lib/auth";
import { getBidQuotaUsage } from "@/lib/billing/entitlements";
import { formatCHF, formatLongDate } from "@/lib/format";
import { kmBetween, locate } from "@/lib/locate";
import { createClient } from "@/lib/supabase/server";
import type { ShootDetail } from "./data";
import { NewOffer } from "./new-offer";
import { Brief, ShootSteps } from "./parts";
import { SentOffer } from "./sent-offer";
import s from "./shoot.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/** The page of a photographer, who sees only their own offer (RLS). */
export async function PhotographerView({
  shoot,
  viewer,
}: {
  shoot: ShootDetail;
  viewer: Viewer;
}) {
  const supabase = await createClient();
  const [t, { data: bid }] = await Promise.all([
    getTranslations("shootDetail"),
    supabase
      .from("bids")
      .select("id, amount_chf, message, status, created_at")
      .eq("shoot_id", shoot.id)
      .eq("photographer_id", viewer.id)
      .maybeSingle(),
  ]);
  const home = locate(viewer.city, viewer.canton);
  const km = kmBetween(home, shoot.location);
  const second =
    km === null
      ? shoot.location_city
      : km < 2
        ? t("nextDoor", { place: shoot.location_city })
        : t("kmFrom", { place: shoot.location_city, km, from: viewer.city ?? "" });

  const clientName = shoot.client?.display_name ?? null;
  const budget =
    shoot.budget_min_chf === null || shoot.budget_max_chf === null
      ? null
      : { min: shoot.budget_min_chf, max: shoot.budget_max_chf };
  const accepted = bid?.status === "accepted";

  let part: ReactNode;
  if (accepted && (shoot.status === "assigned" || shoot.status === "completed")) {
    part = <Booked shoot={shoot} amountChf={bid.amount_chf} bidId={bid.id} />;
  } else if (bid && bid.status !== "withdrawn" && shoot.status === "cancelled") {
    part = (
      <Closed
        title={t("cancelled.title")}
        second={t("mine.cancelled", { name: clientName ?? t("theClient") })}
        text={
          shoot.cancellation_reason
            ? t("cancelled.reason", { reason: shoot.cancellation_reason })
            : null
        }
        shoot={shoot}
      />
    );
  } else if (bid?.status === "declined") {
    part = (
      <Closed
        title={t("mine.declinedTitle")}
        second={t("mine.declined", { name: clientName ?? t("theClient") })}
        text={t("mine.yourOffer", { amount: formatCHF(bid.amount_chf) })}
        shoot={shoot}
      />
    );
  } else if (bid?.status === "pending" && shoot.takesOffers) {
    part = (
      <SentOffer
        offer={{ id: bid.id, amountChf: bid.amount_chf, message: bid.message }}
        budget={budget}
        clientName={clientName}
      />
    );
  } else if (bid?.status === "pending") {
    part = (
      <Closed
        title={t("mine.expiredTitle")}
        second={t("mine.expired")}
        text={t("mine.yourOffer", { amount: formatCHF(bid.amount_chf) })}
        shoot={shoot}
      />
    );
  } else if (!shoot.takesOffers) {
    part = <Closed title={t("mine.closedTitle")} second={t("mine.closed")} shoot={shoot} />;
  } else if (viewer.is_suspended) {
    part = <Closed title={t("mine.suspendedTitle")} second={t("mine.suspended")} shoot={shoot} />;
  } else {
    part = (
      <AskPrice shoot={shoot} viewer={viewer} budget={budget} withdrawn={bid?.status === "withdrawn"} />
    );
  }

  return (
    <>
      <Brief shoot={shoot} second={second} />
      <Section>{part}</Section>
      {bid && (bid.status === "pending" || accepted) && shoot.status !== "cancelled" ? (
        <ShootSteps shoot={shoot} sentAt={bid.created_at} />
      ) : null}
      <Section space="near">
        <ReportButton targetType="shoot" targetId={shoot.id} />
      </Section>
    </>
  );
}

async function AskPrice({
  shoot,
  viewer,
  budget,
  withdrawn,
}: {
  shoot: ShootDetail;
  viewer: Viewer;
  budget: { min: number; max: number } | null;
  /** They took an offer back; a new one replaces it and is not counted again. */
  withdrawn: boolean;
}) {
  const supabase = await createClient();
  const [t, { used, limit }, incomplete] = await Promise.all([
    getTranslations("bidSheet"),
    getBidQuotaUsage(supabase, viewer.id, new Date()),
    photographerNeedsOnboarding(),
  ]);
  const left = used >= limit ? -1 : limit - used - (withdrawn ? 0 : 1);
  return (
    <div className={s.part}>
      <div>
        <Heading second={t("noCommission")}>{t("title")}</Heading>
        {withdrawn ? <p className="max-w-[24em] pt-6 text-mute">{t("withdrawn")}</p> : null}
        {incomplete ? (
          <p className="max-w-[24em] pt-6 text-mute">
            {t("incomplete")}
            <br />
            <TextLink href="/onboarding">{t("complete")}</TextLink>
          </p>
        ) : null}
      </div>
      <NewOffer
        shootId={shoot.id}
        budget={budget}
        clientName={shoot.client?.display_name ?? null}
        quota={Number.isFinite(limit) ? { limit, left } : null}
      />
    </div>
  );
}

/** Nothing to do here any more: what happened, and the way to other shoots. */
async function Closed({
  title,
  second,
  text,
  shoot,
}: {
  title: string;
  second: string;
  /** About their own offer; without it the shoot was never open to them. */
  text?: string | null;
  shoot: ShootDetail;
}) {
  const t = await getTranslations("shootDetail");
  return (
    <div>
      <div data-testid={text === undefined ? undefined : "mybid-status"}>
        <Heading className={s.big} second={second}>
          {title}
        </Heading>
      </div>
      {text ? <p className={`${s.text} pt-8`}>{text}</p> : null}
      <div className={`${actionsClass} pt-8`}>
        <Link href="/shoots" className={buttonClass("primary", "lg")}>
          {t("moreShoots")}
        </Link>
        {shoot.conversationId ? (
          <TextLink href={`/messages/${shoot.conversationId}`} data-testid="open-conversation">
            {t("conversation")}
          </TextLink>
        ) : null}
      </div>
    </div>
  );
}

/** The client chose them: who it is, how to reach them, and later the rating. */
async function Booked({
  shoot,
  amountChf,
  bidId,
}: {
  shoot: ShootDetail;
  amountChf: number;
  bidId: string;
}) {
  const [t, tWon, tKit, locale] = await Promise.all([
    getTranslations("shootDetail"),
    getTranslations("moments.won"),
    getTranslations("kit"),
    getLocale(),
  ]);
  const name = shoot.client?.display_name ?? t("theClient");
  const { review } = shoot;
  const completed = shoot.status === "completed";
  const messages = shoot.conversationId ? `/messages/${shoot.conversationId}` : "/messages";

  return (
    <div>
      {/* They usually learn of it by opening this page (from the bell or the
          email), so the moment fires here, once per device, and only while
          the shoot is still ahead. */}
      {!completed && shoot.shoot_date >= shoot.today ? (
        <ShowMomentOnce
          id={`won:${bidId}`}
          moment={{
            title: tWon("title"),
            body: tWon("body", { client: name }),
            details: [
              { label: tWon("shoot"), value: shoot.title },
              { label: tWon("date"), value: formatLongDate(shoot.shoot_date, locale) },
              { label: tWon("location"), value: shoot.location_city },
              { label: tWon("offer"), value: formatCHF(amountChf) },
            ],
            primary: { label: tWon("message", { client: name }), href: messages },
            secondary: { label: tWon("later") },
          }}
        />
      ) : null}
      <div data-testid="mybid-status">
        <Heading
          className={s.big}
          second={
            completed
              ? t(review ? "mine.rated" : "mine.notRated", { name })
              : t("booked.second")
          }
        >
          {t(completed ? "done.title" : "booked.title")}
        </Heading>
      </div>
      {review ? (
        <div className="pt-8">
          <RatingDots value={review.rating} label={ratingText(tKit, review.rating)} size={22} />
          {review.comment ? <p className={`${s.text} pt-4`}>{review.comment}</p> : null}
        </div>
      ) : null}
      <Facts className="mt-10">
        <Fact label={t("client")}>{name}</Fact>
        <Fact
          label={t("when")}
          end={
            <a
              href={`/api/shoots/${shoot.id}/ics`}
              className="underline underline-offset-[5px] hover:text-accent"
            >
              {t("calendar")}
            </a>
          }
        >
          {whenText(tKit, locale, shoot)}
        </Fact>
        <Fact label={t("price")}>{formatCHF(amountChf)}</Fact>
        <ContactReveal shootId={shoot.id} />
      </Facts>
      <div className={`${actionsClass} pt-6`}>
        {shoot.conversationId ? (
          <Link
            href={messages}
            data-testid="open-conversation"
            className={buttonClass("primary", "lg")}
          >
            {t("message")}
          </Link>
        ) : null}
        <DisputePanel shootId={shoot.id} existingStatus={shoot.disputeStatus} />
      </div>
    </div>
  );
}

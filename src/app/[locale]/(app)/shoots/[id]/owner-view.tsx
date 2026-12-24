import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { CancelShootButton } from "@/components/cancel-shoot-button";
import { CompleteShootButton } from "@/components/complete-shoot-button";
import { ContactReveal } from "@/components/contact-reveal";
import { DisputePanel } from "@/components/dispute-panel";
import { ReliefCrop } from "@/components/kit/map";
import { Fact, Facts } from "@/components/kit/rows";
import { RatingDots } from "@/components/kit/steps";
import {
  actionsClass,
  HeadRow,
  leadClass,
  Section,
  TextLink,
  Title,
  Verified,
} from "@/components/kit/text";
import { ratingText, reliefText, whenText } from "@/components/kit/words";
import { Photo } from "@/components/landing/photo";
import { OffersSeenProvider } from "@/components/offers-seen";
import { ReviewForm } from "@/components/review-form";
import { buttonClass } from "@/components/ui/button";
import { ShowToastOnce } from "@/components/ui/toaster";
import type { getProfile } from "@/lib/auth";
import { CONTACT_EMAIL } from "@/lib/contact";
import { formatCHF, formatLongDate } from "@/lib/format";
import { nearbyPhotographers } from "@/lib/nearby-photographers";
import { loadOffers, type Offer } from "@/lib/shoot-offers";
import { shootStage } from "@/lib/shoot-stage";
import { createClient } from "@/lib/supabase/server";
import type { ShootDetail } from "./data";
import { InviteStrip } from "./invite-strip";
import { Offers } from "./offers";
import { About, ShootSteps } from "./parts";
import { PublishedView } from "./published-view";
import s from "./shoot.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/** The page of the client who posted the shoot. */
export async function OwnerView({
  shoot,
  viewer,
  justPublished,
  askedId,
  failedPhotos,
}: {
  shoot: ShootDetail;
  viewer: Viewer;
  /** They come straight from the form (?published=1). */
  justPublished: boolean;
  /** Whom the form was to ask (?fuer=). */
  askedId: string | null;
  /** Photos that did not make it with the form (?imgFailed=2). */
  failedPhotos: number;
}) {
  const [t, locale, { offers, past, bidders }] = await Promise.all([
    getTranslations("shootDetail"),
    getLocale(),
    loadOffers(shoot),
  ]);
  const stage = shootStage(
    { ...shoot, offers: offers.length, reviewed: !!shoot.review },
    shoot.today
  );

  const warning =
    failedPhotos > 0 ? (
      <p role="status" data-testid="ref-upload-warning">
        {t("photosFailed", { count: failedPhotos })}
      </p>
    ) : null;

  // Until the first offer arrives: from then on there is something to decide.
  if (justPublished && stage === "waiting" && past === 0) {
    return <PublishedView shoot={shoot} emails={viewer.notify_bids} askedId={askedId} warning={warning} />;
  }

  const [booking] = offers;
  const shootDate = formatLongDate(shoot.shoot_date, locale);
  let top: ReactNode;
  let actions: ReactNode = null;
  const openActions = (
    <>
      <TextLink href={`/shoots/${shoot.id}/edit`}>{t("edit")}</TextLink>
      <CancelShootButton shootId={shoot.id} />
    </>
  );

  if (stage === "booked" || stage === "finish" || stage === "review" || stage === "done") {
    top = <Booking shoot={shoot} booking={booking ?? null} past={past} />;
    // A booking can still fall through (postponed, ill), but only before the
    // shoot day and with no dispute open; afterwards it is closed or disputed
    // (the database enforces it too).
    if (shoot.status === "assigned" && shoot.shoot_date > shoot.today && shoot.disputeStatus !== "open") {
      actions = <CancelShootButton shootId={shoot.id} booked />;
    }
  } else if (stage === "cancelled") {
    top = <Cancelled shoot={shoot} booking={booking ?? null} past={past} />;
  } else if (stage === "blocked") {
    const title = <Title second={t("blocked.title")}>{shoot.title}</Title>;
    const why = (
      <p className={leadClass}>
        {t("blocked.text")}{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4 hover:text-accent">
          {CONTACT_EMAIL}
        </a>
      </p>
    );
    top =
      offers.length > 0 ? (
        <Offers
          offers={offers}
          shootDate={shootDate}
          title={title}
          lead={
            <Section space="none">
              <div className="pb-14">{why}</div>
            </Section>
          }
          closed
        />
      ) : (
        <Section space="top">
          {title}
          <div className="pt-8">{why}</div>
        </Section>
      );
    actions = openActions;
  } else {
    const expired = stage === "expired";
    const pastNote =
      past > 0 ? <p className="pt-7 text-mute">{t("pastOffers", { count: past })}</p> : null;
    const expiredNotice = expired ? (
      <Section space="none">
        <div className="pb-14" data-testid="shoot-expired">
          <p className={leadClass}>{t("expired.text", { offers: offers.length })}</p>
          <div className={`${actionsClass} pt-6`}>
            <Link href={`/shoots/${shoot.id}/edit`} className={buttonClass("primary", "lg")}>
              {t("expired.changeDate")}
            </Link>
            <TextLink href="/shoots/new">{t("newShoot")}</TextLink>
          </div>
        </div>
      </Section>
    ) : null;

    top =
      offers.length > 0 ? (
        <Offers
          offers={offers}
          shootDate={shootDate}
          title={
            <Title
              second={
                expired
                  ? t("expired.title")
                  : t("offers.title", {
                      count: offers.length,
                      amount: formatCHF(Math.min(...offers.map((o) => o.amountChf))),
                    })
              }
            >
              {shoot.title}
            </Title>
          }
          lead={expiredNotice}
          note={pastNote}
          closed={expired}
        />
      ) : (
        <>
          <Section space="top">
            <HeadRow>
              <Title
                second={t(
                  expired ? "expired.title" : past > 0 ? "offers.noneLeft" : "offers.none"
                )}
              >
                {shoot.title}
              </Title>
            </HeadRow>
          </Section>
          {expiredNotice ?? <Invitations shoot={shoot} bidders={bidders} />}
          {pastNote ? <Section space="none">{pastNote}</Section> : null}
        </>
      );
    actions = openActions;
  }

  return (
    // Records this visit, so that offers arriving later read as new.
    <OffersSeenProvider shootId={shoot.id} visitAt={new Date().toISOString()}>
      {stage === "offers" && offers.length === 1 && past === 0 ? <FirstOffer id={shoot.id} /> : null}
      {warning ? (
        <Section space="none" className="pt-6">
          {warning}
        </Section>
      ) : null}
      {top}
      {/* These wait for nothing: there is no way to show. */}
      {stage === "cancelled" ||
      stage === "blocked" ||
      (stage === "expired" && offers.length === 0) ? null : (
        <ShootSteps shoot={shoot} offers={offers.length} />
      )}
      <About shoot={shoot}>{actions ? <div className={actionsClass}>{actions}</div> : null}</About>
    </OffersSeenProvider>
  );
}

/**
 * The first offer is when a posted shoot comes alive. Marked once, and only
 * while it really is the only one: whoever comes back to three sees them.
 */
async function FirstOffer({ id }: { id: string }) {
  const t = await getTranslations("toast");
  return (
    <ShowToastOnce
      id={`first-offer:${id}`}
      message={t("firstOffer")}
      options={{ description: t("firstOfferDesc") }}
    />
  );
}

/** While nobody has sent a price: who could, to be asked directly. */
async function Invitations({ shoot, bidders }: { shoot: ShootDetail; bidders: string[] }) {
  const supabase = await createClient();
  const [t, { data: invitations }, { data: busy }] = await Promise.all([
    getTranslations("shootDetail"),
    supabase
      .from("shoot_invitations")
      .select("photographer_id, photographer:profiles!shoot_invitations_photographer_id_fkey(display_name)")
      .eq("shoot_id", shoot.id)
      .order("created_at"),
    supabase.from("photographer_unavailable").select("photographer_id").eq("date", shoot.shoot_date),
  ]);
  const invited = invitations ?? [];
  const people = await nearbyPhotographers({
    from: shoot.location,
    canton: shoot.canton,
    type: shoot.type,
    discipline: shoot.discipline,
    without: [...bidders, ...invited.map((i) => i.photographer_id), ...(busy ?? []).map((b) => b.photographer_id)],
    limit: 3,
  });
  const names = invited.flatMap((i) => (i.photographer ? [i.photographer.display_name] : []));

  return (
    <Section space="none" id="einladen" className="scroll-mt-8">
      <p className={`${s.text} pb-8`}>{t(people.length > 0 ? "invite.text" : "invite.textOnly")}</p>
      <InviteStrip shootId={shoot.id} people={people} />
      <div className="pt-5">
        {names.length > 0 ? (
          <p className="text-mute">{t("invite.sent", { names: names.join(", ") })}</p>
        ) : null}
        <TextLink
          href={`/photographers?canton=${shoot.canton}&type=${shoot.type}`}
          data-testid="find-photographers-cta"
        >
          {t("invite.more")}
        </TextLink>
      </div>
    </Section>
  );
}

/** Booked, and later closed: who comes, for how much, and how to reach them. */
async function Booking({
  shoot,
  booking,
  past,
}: {
  shoot: ShootDetail;
  booking: Offer | null;
  /** The offers that were not chosen. */
  past: number;
}) {
  const [t, tKit, locale] = await Promise.all([
    getTranslations("shootDetail"),
    getTranslations("kit"),
    getLocale(),
  ]);
  const person = booking?.person ?? null;
  const name = person?.name ?? t("offers.someone");
  const { review } = shoot;
  const completed = shoot.status === "completed";
  // The server closes a shoot from its day on, not before.
  const canClose = shoot.status === "assigned" && shoot.shoot_date <= shoot.today;
  const message = shoot.conversationId ? (
    <Link
      href={`/messages/${shoot.conversationId}`}
      data-testid="open-conversation"
      className={buttonClass(canClose || (completed && !review) ? "secondary" : "primary", "lg")}
    >
      {t("message")}
    </Link>
  ) : null;

  return (
    <Section space="top">
      <div className={s.booking}>
        <div>
          <Title
            second={
              review
                ? t("done.thanks")
                : completed
                  ? t("done.how", { name })
                  : canClose
                    ? t("booked.over")
                    : t("booked.second")
            }
          >
            {t(completed ? "done.title" : "booked.title")}
          </Title>

          {completed ? (
            <div className="pt-7">
              {review ? (
                <div data-testid="review-summary">
                  <RatingDots value={review.rating} label={ratingText(tKit, review.rating)} size={22} />
                  {review.comment ? <p className={`${s.text} pt-4`}>{review.comment}</p> : null}
                  {review.reply ? (
                    <p className="max-w-[34em] whitespace-pre-line pt-4 text-mute">
                      {t("done.reply", { name, text: review.reply })}
                    </p>
                  ) : null}
                </div>
              ) : (
                <ReviewForm shootId={shoot.id} />
              )}
            </div>
          ) : null}

          <Facts>
            <Fact label={t("shoot")}>{shoot.title}</Fact>
            <Fact
              label={t("when")}
              end={
                <a href={`/api/shoots/${shoot.id}/ics`} className="underline underline-offset-[5px] hover:text-accent">
                  {t("calendar")}
                </a>
              }
            >
              {whenText(tKit, locale, shoot)}
            </Fact>
            <BookingFacts booking={booking} />
            <ContactReveal shootId={shoot.id} />
          </Facts>

          <div className={`${actionsClass} pt-6`}>
            {canClose ? <CompleteShootButton shootId={shoot.id} /> : null}
            {message}
            <DisputePanel shootId={shoot.id} existingStatus={shoot.disputeStatus} />
          </div>
          {completed ? null : (
            <p className="max-w-[34em] pt-4 text-mute">
              {t(canClose ? "booked.closeNow" : "booked.closeLater")}{" "}
              {past > 0 ? t("pastOffers", { count: past }) : null}
            </p>
          )}
        </div>
        <div className={s.bookingPicture}>
          {person?.photo ? (
            <Photo
              photo={person.photo}
              alt={tKit("photoBy", { name })}
              sizes="(max-width: 999px) 100vw, 50vw"
              eager
            />
          ) : (
            <ReliefCrop
              place={person?.place ?? null}
              label={person?.city ? reliefText(tKit, person.city) : undefined}
              zoom={2300}
              large
            />
          )}
        </div>
      </div>
    </Section>
  );
}

/** Who was chosen, for how much, and what they wrote with it. */
async function BookingFacts({ booking }: { booking: Offer | null }) {
  const [t, tKit] = await Promise.all([getTranslations("shootDetail"), getTranslations("kit")]);
  const person = booking?.person ?? null;
  return (
    <>
      <Fact
        label={t("photographer")}
        end={
          person ? (
            <Link
              href={`/photographers/${person.id}`}
              className="underline underline-offset-[5px] hover:text-accent"
            >
              {t("profile")}
            </Link>
          ) : null
        }
      >
        {person?.name ?? t("offers.someone")}{" "}
        {person?.verified ? <Verified>{tKit("verified")}</Verified> : null}
      </Fact>
      {booking ? <Fact label={t("price")}>{formatCHF(booking.amountChf)}</Fact> : null}
      {booking?.message ? (
        <Fact label={t("offerMessage")}>
          <span className="whitespace-pre-line">{booking.message}</span>
        </Fact>
      ) : null}
    </>
  );
}

async function Cancelled({
  shoot,
  booking,
  past,
}: {
  shoot: ShootDetail;
  /** Who had been booked, when it was called off only then. */
  booking: Offer | null;
  /** The offers that were not chosen. */
  past: number;
}) {
  const t = await getTranslations("shootDetail");
  return (
    <Section space="top" data-testid="shoot-stepper-cancelled">
      <Title second={t("cancelled.title")}>{shoot.title}</Title>
      {shoot.cancellation_reason ? (
        <p className={`${s.text} pt-8`}>
          {t("cancelled.reason", { reason: shoot.cancellation_reason })}
        </p>
      ) : null}
      {booking ? (
        <Facts className="mt-8">
          <BookingFacts booking={booking} />
        </Facts>
      ) : null}
      {past > 0 ? <p className="pt-7 text-mute">{t("pastOffers", { count: past })}</p> : null}
      <div className={`${actionsClass} pt-8`}>
        <Link href="/shoots/new" className={buttonClass("primary", "lg")}>
          {t("newShoot")}
        </Link>
        {shoot.conversationId ? (
          <TextLink href={`/messages/${shoot.conversationId}`} data-testid="open-conversation">
            {t("conversation")}
          </TextLink>
        ) : null}
      </div>
    </Section>
  );
}

"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Segments } from "@/components/kit/choice";
import { ReliefCrop } from "@/components/kit/map";
import { Caption } from "@/components/kit/photos";
import { RatingDots } from "@/components/kit/steps";
import { HeadRow, linkClass, Section, Verified } from "@/components/kit/text";
import { ratingText, reliefText, whereText } from "@/components/kit/words";
import { Photo } from "@/components/landing/photo";
import { NewBadge } from "@/components/new-badge";
import { useIsNewOffer } from "@/components/offers-seen";
import { Button } from "@/components/ui/button";
import { useBidDecision } from "@/components/use-bid-decision";
import { sortBids, type BidSortMode } from "@/lib/bid-sort";
import { formatCHF } from "@/lib/format";
import type { Offer } from "@/lib/shoot-offers";
import s from "./offers.module.css";

/** A longer message is cut after a few lines, with the rest one click away. */
const LONG_MESSAGE = 200;

/**
 * The offers a client chooses from, under the page's title. With two or more
 * they stand side by side and can be put in another order; the page itself
 * recommends none.
 */
export function Offers({
  offers,
  shootDate,
  title,
  lead,
  note,
  closed = false,
}: {
  offers: Offer[];
  /** Already in the page's language, for the booking confirmation. */
  shootDate: string;
  title: ReactNode;
  /** Something to know before looking at them. */
  lead?: ReactNode;
  /** Quiet line under the offers. */
  note?: ReactNode;
  /** To look at only: the day has passed, nothing can be accepted. */
  closed?: boolean;
}) {
  const t = useTranslations("shootDetail.offers");
  const sortable = useMemo(
    () =>
      offers.map((offer) => ({
        ...offer,
        km: offer.person?.km ?? null,
        rating: offer.person?.rating ?? { avg: 0, count: 0 },
      })),
    [offers]
  );
  // Only orders that say something: no distances, no "nearest".
  const modes: BidSortMode[] = [
    ...(sortable.some((o) => o.km !== null) ? (["near"] as const) : []),
    "price",
    ...(sortable.some((o) => o.rating.count > 0) ? (["rating"] as const) : []),
    "newest",
  ];
  const [picked, setPicked] = useState<BidSortMode | null>(null);
  const mode = picked && modes.includes(picked) ? picked : modes[0] === "near" ? "near" : "newest";
  const several = offers.length > 1;

  return (
    <div data-testid={several ? "bid-compare" : undefined}>
      <Section space="top">
        <HeadRow align="end">
          {title}
          {several ? (
            <Segments
              label={t("sortLabel")}
              value={mode}
              choices={modes.map((value) => ({ value, label: t(`sort.${value}`) }))}
              onPick={(value) => setPicked(value as BidSortMode)}
              testId="bid-sort"
              className="max-lg:w-full"
            />
          ) : null}
        </HeadRow>
      </Section>
      {lead}
      <Section space="none" data-testid="bids-list">
        <div
          className={s.offers}
          data-count={offers.length}
          data-testid={several ? "bid-compare-grid" : undefined}
        >
          {sortBids(sortable, mode).map((offer, i) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              shootDate={shootDate}
              others={offers.length - 1}
              closed={closed}
              eager={i < 2}
            />
          ))}
        </div>
        {note}
      </Section>
    </div>
  );
}

function OfferCard({
  offer,
  shootDate,
  others,
  closed,
  eager,
}: {
  offer: Offer;
  shootDate: string;
  /** How many more there are to choose from. */
  others: number;
  closed: boolean;
  /** Its photo is in view when the page opens. */
  eager: boolean;
}) {
  const wide = others === 0;
  const t = useTranslations("shootDetail.offers");
  const tKit = useTranslations("kit");
  const isNew = useIsNewOffer(offer.createdAt);
  const [open, setOpen] = useState(false);
  const { accept, decline, isPending, error } = useBidDecision({
    bidId: offer.id,
    photographerName: offer.person?.name ?? null,
    amountChf: offer.amountChf,
    shootDateLabel: shootDate,
    otherOffers: others,
  });
  const { person } = offer;
  const long = offer.message.length > LONG_MESSAGE;
  const profile = person ? `/photographers/${person.id}` : null;
  const picture = person?.photo ? (
    <Photo
      photo={person.photo}
      alt={tKit("photoBy", { name: person.name })}
      sizes={wide ? "(max-width: 999px) 100vw, 62vw" : "(max-width: 999px) 100vw, 50vw"}
      eager={eager}
    />
  ) : (
    <ReliefCrop
      place={person?.place ?? null}
      label={person?.city ? reliefText(tKit, person.city) : undefined}
      zoom={wide ? 2300 : 1700}
      large
    />
  );

  return (
    <article className={s.offer} data-testid={`bid-${offer.id}`}>
      {profile ? (
        // The name below leads to the same page: one stop for the keyboard.
        <Link href={profile} className={s.photo} tabIndex={-1}>
          {picture}
        </Link>
      ) : (
        <div className={s.photo}>{picture}</div>
      )}
      <div className={s.who}>
        <Caption
          who={
            profile && person ? (
              <Link href={profile} className="hover:underline">
                {person.name}
              </Link>
            ) : (
              t("someone")
            )
          }
          beside={
            <span className="flex gap-3">
              {isNew ? <NewBadge label={t("new")} testId="offer-new" /> : null}
              {person?.verified ? <Verified>{tKit("verified")}</Verified> : null}
            </span>
          }
          left={person ? whereText(tKit, person.city, person.km) : null}
        />
        {person ? (
          <p className={s.record}>
            {person.rating.count > 0 ? (
              <RatingDots value={person.rating.avg} label={ratingText(tKit, person.rating.avg)} />
            ) : null}
            <span>
              {t("record", {
                reviews: person.rating.count,
                shoots: person.completedShoots,
                year: String(person.since),
              })}
            </span>
          </p>
        ) : null}
      </div>
      <p className={s.price}>{formatCHF(offer.amountChf)}</p>
      <div>
        <p className={s.message} data-short={(long && !open) || undefined}>
          {offer.message}
        </p>
        {long ? (
          <button
            type="button"
            className={linkClass}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t(open ? "readLess" : "readMore")}
          </button>
        ) : null}
      </div>
      {closed ? null : (
        <div className={s.actions}>
          <Button
            type="button"
            size="lg"
            pending={isPending}
            onClick={accept}
            data-testid={`bid-accept-${offer.id}`}
          >
            {t("accept")}
          </Button>
          <button
            type="button"
            className={linkClass}
            disabled={isPending}
            onClick={decline}
            data-testid={`bid-decline-${offer.id}`}
          >
            {t("decline")}
          </button>
          {error ? (
            <p role="alert" className="w-full text-accent">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </article>
  );
}

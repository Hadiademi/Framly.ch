import { getLocale, getTranslations } from "next-intl/server";
import { RatingDots } from "@/components/kit/steps";
import { Heading, leadClass, Section } from "@/components/kit/text";
import { ratingText } from "@/components/kit/words";
import { ReportButton } from "@/components/report-button";
import { formatLongDate } from "@/lib/format";
import type { PublicProfile } from "./data";
import s from "./profile.module.css";

/** What clients wrote after a booking, the newest first. */
export async function Reviews({
  profile: { name, rating, reviews },
  canReport,
}: {
  profile: PublicProfile;
  canReport: boolean;
}) {
  const [t, tKit, tReview, locale] = await Promise.all([
    getTranslations("publicProfile"),
    getTranslations("kit"),
    getTranslations("review"),
    getLocale(),
  ]);

  if (reviews.length === 0) {
    return (
      <Section>
        <Heading second={t("reviewsHint")}>{t("noReviews")}</Heading>
      </Section>
    );
  }

  return (
    <Section id="reviews">
      <Heading
        second={
          rating.count > 1
            ? t("average", { rating: ratingText(tKit, rating.avg) })
            : t("reviewsHint")
        }
        className="pb-7"
      >
        {t("reviews", { count: rating.count })}
      </Heading>
      <ul className="border-b border-line">
        {reviews.map((review) => (
          <li key={review.id} className={`${s.three} ${s.review}`}>
            <div className="flex flex-col items-start">
              <RatingDots value={review.rating} label={ratingText(tKit, review.rating)} />
              <p className="pt-2 font-medium">{review.by}</p>
              <p className="text-mute">{formatLongDate(review.day, locale)}</p>
            </div>
            <div className={s.words}>
              {review.comment ? (
                <p className={`${leadClass} whitespace-pre-line [overflow-wrap:anywhere]`}>
                  {review.comment}
                </p>
              ) : null}
              {review.reply ? (
                <div className={s.reply}>
                  <p className="pb-1 font-medium">{tReview("replyFrom", { name })}</p>
                  <p className="max-w-[38em] whitespace-pre-line text-mute [overflow-wrap:anywhere]">
                    {review.reply}
                  </p>
                </div>
              ) : null}
              {canReport ? (
                <div className="pt-2">
                  <ReportButton targetType="review" targetId={review.id} compact />
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {rating.count > reviews.length ? (
        <p className="pt-4 text-mute">{t("newest", { count: reviews.length })}</p>
      ) : null}
    </Section>
  );
}

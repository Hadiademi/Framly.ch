import { getLocale, getTranslations } from "next-intl/server";
import { RatingDots } from "@/components/kit/steps";
import { ratingText } from "@/components/kit/words";
import { formatLongDate } from "@/lib/format";
import type { OwnReview } from "./data";
import { Part } from "./part";
import s from "./profile.module.css";
import { ReviewReply } from "./review-reply";

/** What clients wrote, and the photographer's one answer to each. */
export async function OwnReviews({ reviews }: { reviews: OwnReview[] }) {
  const [t, tKit, tReview, tPublic, locale] = await Promise.all([
    getTranslations("profile"),
    getTranslations("kit"),
    getTranslations("review"),
    getTranslations("publicProfile"),
    getLocale(),
  ]);

  if (reviews.length === 0) {
    return (
      <Part id="reviews" title={tReview("reviews")}>
        <p className="pt-3 text-[19px]">{tPublic("noReviews")}</p>
        <p className="text-mute">{tPublic("reviewsHint")}</p>
      </Part>
    );
  }

  const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  return (
    <Part
      id="reviews"
      title={tReview("reviews")}
      second={
        reviews.length > 1 ? tPublic("average", { rating: ratingText(tKit, average) }) : undefined
      }
    >
      <ul>
        {reviews.map((review) => (
          <li key={review.id} className={s.review}>
            <RatingDots value={review.rating} label={ratingText(tKit, review.rating)} />
            {review.comment ? (
              <p className="pt-3 whitespace-pre-line text-[19px] leading-[27px] [overflow-wrap:anywhere]">
                {review.comment}
              </p>
            ) : null}
            <p className="pt-1 text-mute">
              {[review.by, formatLongDate(review.day, locale)].filter(Boolean).join(", ")}
            </p>
            {review.reply ? (
              <div className={s.reply}>
                <p className="font-medium">{t("yourReply")}</p>
                <p className="whitespace-pre-line text-mute [overflow-wrap:anywhere]">
                  {review.reply}
                </p>
              </div>
            ) : (
              <ReviewReply reviewId={review.id} by={review.by} />
            )}
          </li>
        ))}
      </ul>
    </Part>
  );
}

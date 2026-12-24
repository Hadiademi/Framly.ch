"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { TextField } from "@/components/kit/field";
import { ratingText } from "@/components/kit/words";
import { Button } from "@/components/ui/button";
import { submitReviewAction } from "@/lib/actions/reviews";
import { errorKey } from "@/lib/error-messages";
import s from "./review-form.module.css";

/** One to five dots and a few words about the photographer, after the shoot. */
export function ReviewForm({ shootId }: { shootId: string }) {
  const t = useTranslations("review");
  const tKit = useTranslations("kit");
  const tErr = useTranslations("errors");
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const shown = hover || rating;

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await submitReviewAction(shootId, {
        rating,
        comment: comment.trim() || undefined,
      });
      // The page then thanks for it and shows it.
      if (res.ok) router.refresh();
      else setError(tErr(errorKey(res.error)));
    });
  }

  return (
    <div className="flex max-w-[34em] flex-col items-start gap-6">
      <div
        role="group"
        aria-label={t("yourRating")}
        className={s.rating}
        onPointerLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            data-testid={`review-star-${i}`}
            data-on={i <= shown}
            aria-pressed={i === rating}
            aria-label={ratingText(tKit, i)}
            onClick={() => setRating(i)}
            // A finger does not hover: only a mouse previews.
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
          />
        ))}
      </div>
      <TextField
        label={t("comment")}
        rows={2}
        maxLength={2000}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        error={error}
        className="w-full"
        data-testid="review-comment"
      />
      <Button
        type="button"
        size="lg"
        pending={isPending}
        disabled={rating < 1}
        onClick={submit}
        data-testid="review-submit"
      >
        {t("submit")}
      </Button>
    </div>
  );
}

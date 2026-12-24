"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { TextField } from "@/components/kit/field";
import { linkClass } from "@/components/kit/text";
import { useRouter } from "@/i18n/navigation";
import { replyToReview } from "@/lib/actions/reviews";
import { EditForm, useSave, useTurn } from "./edit-row";

const REPLY_MAX = 2000;

/** The one public answer a photographer may give to a review. */
export function ReviewReply({ reviewId, by }: { reviewId: string; by: string }) {
  const t = useTranslations("profile");
  const tReview = useTranslations("review");
  const tToast = useTranslations("toast");
  const router = useRouter();
  const { root, isOpen, setTurn, close } = useTurn<HTMLDivElement>();
  const [text, setText] = useState("");
  const { save, pending, error, setError } = useSave(() => router.refresh());

  return (
    <div ref={root}>
      {isOpen ? (
        <div className="pt-4">
          <EditForm
            pending={pending}
            error={error}
            submit={tReview("replySubmit")}
            testId="review-reply-submit"
            onCancel={close}
            onSubmit={() => {
              const reply = text.trim();
              if (!reply) setError(t("replyMissing"));
              else {
                save(() => replyToReview(reviewId, { text: reply }), tToast("replySubmitted"));
              }
            }}
          >
            <TextField
              data-testid="review-reply-text"
              label={t("yourReply")}
              hint={t("replyHint")}
              rows={3}
              maxLength={REPLY_MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </EditForm>
        </div>
      ) : (
        <button
          type="button"
          className={linkClass}
          data-testid="review-reply-open"
          onClick={() => setTurn({ open: true, by: "reader" })}
        >
          {t("reply")}
          <span className="sr-only">: {by}</span>
        </button>
      )}
    </div>
  );
}

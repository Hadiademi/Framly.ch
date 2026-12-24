"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { TextField } from "@/components/kit/field";
import { actionsClass, linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { cancelShootAction } from "@/lib/actions/shoots";
import { errorKey } from "@/lib/error-messages";

/** Calls a shoot off, with a word of explanation if the client has one. */
export function CancelShootButton({
  shootId,
  booked = false,
}: {
  shootId: string;
  /** A booking: the photographer is notified (in-app + email). */
  booked?: boolean;
}) {
  const t = useTranslations("shootDetail.cancel");
  const tErr = useTranslations("errors");
  const tToast = useTranslations("toast");
  const { toast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onConfirm() {
    setError(null);
    startTransition(async () => {
      const res = await cancelShootAction(shootId, reason);
      if (res.ok) {
        toast(tToast("shootCancelled"), {
          description: booked ? tToast("shootCancelledAssignedDesc") : undefined,
        });
        router.refresh();
      } else setError(tErr(errorKey(res.error)));
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        data-testid="cancel-shoot"
        className={linkClass}
        onClick={() => setOpen(true)}
      >
        {t("open")}
      </button>
    );
  }

  return (
    <div className="flex w-full max-w-[34em] flex-col gap-5 pt-4">
      <TextField
        label={t("reason")}
        hint={t(booked ? "noteBooked" : "note")}
        error={error}
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        // Opened by the client's own click; the field is what comes next.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        data-testid="cancel-reason"
      />
      <div className={actionsClass}>
        <Button
          type="button"
          variant="danger"
          pending={isPending}
          onClick={onConfirm}
          data-testid="cancel-shoot-confirm"
        >
          {t("confirm")}
        </Button>
        <button
          type="button"
          className={linkClass}
          disabled={isPending}
          onClick={() => setOpen(false)}
        >
          {t("keep")}
        </button>
      </div>
    </div>
  );
}

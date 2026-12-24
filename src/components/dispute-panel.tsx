"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { TextField } from "@/components/kit/field";
import { actionsClass, linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { openDispute } from "@/lib/actions/disputes";

const MIN_CHARS = 10;

/** Tells Framly about a problem with a booking, or how far it has got. */
export function DisputePanel({
  shootId,
  existingStatus,
}: {
  shootId: string;
  existingStatus: "open" | "resolved" | "dismissed" | null;
}) {
  const t = useTranslations("dispute");
  const tToast = useTranslations("toast");
  const { toast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (existingStatus) {
    return <p className="text-mute">{t(`status.${existingStatus}`)}</p>;
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await openDispute(shootId, { reason });
      if (res.ok) {
        toast(tToast("disputeOpened"), {
          description: tToast("disputeOpenedDesc"),
        });
        router.refresh();
      } else setError(t("error"));
    });
  }

  if (!open) {
    return (
      <button type="button" className={linkClass} onClick={() => setOpen(true)}>
        {t("open")}
      </button>
    );
  }

  return (
    <div className="flex w-full max-w-[34em] flex-col gap-5 pt-4">
      <TextField
        label={t("label")}
        hint={t("hint")}
        error={error}
        rows={3}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        // Opened by the reader's own click; the field is what comes next.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
      />
      <div className={actionsClass}>
        <Button
          type="button"
          pending={isPending}
          disabled={reason.trim().length < MIN_CHARS}
          onClick={submit}
        >
          {t("submit")}
        </Button>
        <button
          type="button"
          className={linkClass}
          disabled={isPending}
          onClick={() => setOpen(false)}
        >
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

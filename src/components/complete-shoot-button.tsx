"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toaster";
import { completeShootAction } from "@/lib/actions/shoots";
import { errorKey } from "@/lib/error-messages";

/** Closes a booked shoot; the server accepts it from the shoot day on. */
export function CompleteShootButton({ shootId }: { shootId: string }) {
  const t = useTranslations("shootDetail");
  const tErr = useTranslations("errors");
  const tc = useTranslations("confirm");
  const tToast = useTranslations("toast");
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function onComplete() {
    // Completing is terminal (unlocks the review, can't be undone), so it is
    // confirmed like accept, decline and withdraw.
    const ok = await confirm({
      title: tc("completeTitle"),
      body: tc("completeBody"),
      confirmLabel: tc("completeAction"),
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await completeShootAction(shootId);
      if (res.ok) {
        toast(tToast("shootCompleted"), {
          description: tToast("shootCompletedDesc"),
        });
        router.refresh();
      } else setError(tErr(errorKey(res.error)));
    });
  }

  return (
    <>
      <Button
        type="button"
        size="lg"
        pending={isPending}
        onClick={onComplete}
        data-testid="complete-shoot"
      >
        {t("complete")}
      </Button>
      {error ? (
        <p role="alert" className="w-full text-accent">
          {error}
        </p>
      ) : null}
    </>
  );
}

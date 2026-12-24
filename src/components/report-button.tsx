"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { SelectField, TextField } from "@/components/kit/field";
import { Heading, linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { DialogCloseButton, SheetDialog } from "@/components/ui/sheet-dialog";
import { useToast } from "@/components/ui/toaster";
import { submitReport } from "@/lib/actions/reports";
import { errorKey } from "@/lib/error-messages";
import { REPORT_CATEGORIES, type ReportCategory } from "@/lib/validation/report";

export function ReportButton({
  targetType,
  targetId,
  compact = false,
}: {
  targetType: "profile" | "shoot" | "review" | "message";
  targetId: string;
  /** Only "Melden", for places where it is clear what is meant (reviews, messages). */
  compact?: boolean;
}) {
  const t = useTranslations("report");
  const tErr = useTranslations("errors");
  const tCommon = useTranslations("common");
  const { toast } = useToast();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<ReportCategory>("other");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await submitReport({ targetType, targetId, reason, category });
      if (!res.ok) {
        setError(tErr(errorKey(res.error)));
        return;
      }
      setOpen(false);
      setDone(true);
      toast(t("reportThanks"));
    });
  }

  if (done) return <span className="leading-[44px] text-mute">{t("reported")}</span>;

  return (
    <>
      <button
        type="button"
        data-testid="report-open"
        aria-label={compact ? t(`open.${targetType}`) : undefined}
        className={`${linkClass} text-mute`}
        onClick={() => setOpen(true)}
      >
        {compact ? t("report") : t(`open.${targetType}`)}
      </button>
      <SheetDialog
        open={open}
        onClose={() => setOpen(false)}
        labelledBy={titleId}
        testId="report-dialog"
      >
        {(requestClose) => (
          <form className="flex flex-col gap-6 px-6 pb-7 pt-7" onSubmit={submit}>
            <DialogCloseButton label={tCommon("close")} onClick={requestClose} />
            <Heading id={titleId} second={t("hint")} className="pr-10">
              {t(`open.${targetType}`)}
            </Heading>
            <SelectField
              label={t("reportCategory")}
              small
              data-testid="report-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
            >
              {REPORT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </SelectField>
            <TextField
              label={t("reportReason")}
              rows={4}
              maxLength={1000}
              data-testid="report-reason"
              data-autofocus
              value={reason}
              error={error}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              type="submit"
              size="lg"
              data-testid="report-submit"
              pending={isPending}
              disabled={!reason.trim()}
              className="self-start"
            >
              {t("reportSubmit")}
            </Button>
          </form>
        )}
      </SheetDialog>
    </>
  );
}

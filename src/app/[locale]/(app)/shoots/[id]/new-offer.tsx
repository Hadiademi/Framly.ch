"use client";

import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { submitBidAction } from "@/lib/actions/bids";
import { errorKey } from "@/lib/error-messages";
import { track } from "@/lib/track";
import { PriceForm, type Budget } from "./price-form";

/** A photographer's price for an open shoot, or the way to more offers. */
export function NewOffer({
  shootId,
  budget,
  clientName,
  quota,
}: {
  shootId: string;
  budget: Budget | null;
  /** Who gets notified, named in the confirmation. */
  clientName: string | null;
  /** This month's offers: `left` once this one is out. Null with Premium. */
  quota: { limit: number; left: number } | null;
}) {
  const t = useTranslations("bidSheet");
  const tErr = useTranslations("errors");
  const tToast = useTranslations("toast");
  const { toast } = useToast();
  const router = useRouter();
  const usedUp = quota !== null && quota.left < 0;

  return (
    <PriceForm
      budget={budget}
      clientName={clientName}
      submitLabel={usedUp ? "" : t("send")}
      testIds={{ amount: "bid-amount", message: "bid-message", submit: "bid-submit" }}
      note={
        usedUp ? (
          <>
            <Link href="/pricing" className={buttonClass("primary", "lg")}>
              {t("morePlans")}
            </Link>
            <p className="text-mute">{t("quotaUsedUp", { limit: quota.limit })}</p>
          </>
        ) : (
          <p className="text-mute">{quota ? t("quotaLeft", quota) : t("quotaUnlimited")}</p>
        )
      }
      onSubmit={async (values) => {
        const res = await submitBidAction(shootId, values);
        if (!res.ok) return tErr(errorKey(res.error));
        track("bid");
        // Who was told, and what the offer cost from the monthly quota.
        toast(tToast("bidSubmitted"), {
          description:
            [
              clientName ? tToast("bidSubmittedDesc", { name: clientName }) : null,
              quota ? tToast("bidQuotaLeft", { count: quota.left }) : null,
            ]
              .filter(Boolean)
              .join(" ") || undefined,
          action: { label: tToast("viewMyBids"), href: "/my-bids" },
        });
        router.refresh();
        return null;
      }}
    />
  );
}

"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { actionsClass, Heading, linkClass } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toaster";
import { updateBidAction, withdrawBidAction } from "@/lib/actions/bids";
import { errorKey } from "@/lib/error-messages";
import { formatCHF } from "@/lib/format";
import { PriceForm, type Budget } from "./price-form";
import s from "./shoot.module.css";

/** The photographer's own offer while the client is deciding: to change or take back. */
export function SentOffer({
  offer,
  budget,
  clientName,
}: {
  offer: { id: string; amountChf: number; message: string };
  budget: Budget | null;
  clientName: string | null;
}) {
  const t = useTranslations("bidSheet");
  const tErr = useTranslations("errors");
  const tToast = useTranslations("toast");
  const tc = useTranslations("confirm");
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const router = useRouter();
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function withdraw() {
    const ok = await confirm({
      title: tc("withdrawTitle"),
      body: tc("withdrawBody"),
      confirmLabel: tc("withdrawAction"),
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await withdrawBidAction(offer.id);
      if (res.ok) {
        toast(tToast("bidWithdrawn"));
        router.refresh();
      } else setError(tErr(errorKey(res.error)));
    });
  }

  if (changing) {
    return (
      <div className={s.part}>
        <Heading>{t("changeTitle")}</Heading>
        <PriceForm
          budget={budget}
          clientName={clientName}
          sent={offer}
          submitLabel={t("saveChange")}
          testIds={{ amount: "mybid-amount", message: "mybid-message", submit: "mybid-save" }}
          onCancel={() => setChanging(false)}
          onSubmit={async (values) => {
            const res = await updateBidAction(offer.id, values);
            if (!res.ok) return tErr(errorKey(res.error));
            setChanging(false);
            toast(tToast("bidUpdated"));
            router.refresh();
            return null;
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <div data-testid="mybid-status">
        <Heading
          className={s.big}
          second={t("sentSecond", {
            name: clientName ?? t("theClient"),
            amount: formatCHF(offer.amountChf),
          })}
        >
          {t("sentTitle")}
        </Heading>
      </div>
      <p className={`${s.text} pt-8`}>{offer.message}</p>
      <div className={`${actionsClass} pt-8`}>
        <Link href="/shoots" className={buttonClass("primary", "lg")}>
          {t("moreShoots")}
        </Link>
        <button
          type="button"
          className={linkClass}
          disabled={isPending}
          onClick={() => setChanging(true)}
          data-testid="mybid-edit"
        >
          {t("change")}
        </button>
        <button
          type="button"
          className={linkClass}
          disabled={isPending}
          onClick={withdraw}
          data-testid="mybid-withdraw"
        >
          {t("withdraw")}
        </button>
        {error ? (
          <p role="alert" className="w-full text-accent">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

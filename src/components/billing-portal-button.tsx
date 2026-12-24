"use client";

import { useTranslations } from "next-intl";
import { StripeButton } from "@/components/stripe-button";
import { createPortalSession } from "@/lib/actions/billing";

/** To Stripe's customer portal, from the billing part of the own profile. */
export function BillingPortalButton() {
  const t = useTranslations("profile");
  return (
    <div>
      <StripeButton open={createPortalSession} variant="secondary">
        {t("billingManage")}
      </StripeButton>
    </div>
  );
}

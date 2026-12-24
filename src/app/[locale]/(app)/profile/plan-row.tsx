import { getLocale, getTranslations } from "next-intl/server";
import { BillingPortalButton } from "@/components/billing-portal-button";
import { Fact } from "@/components/kit/rows";
import { TextLink } from "@/components/kit/text";
import { formatLongDate, zurichDayKey } from "@/lib/format";
import type { OwnProfile } from "./data";

/** Which plan, how much of it is used, until when, and the way to change it. */
export async function PlanRow({ plan, subscription }: Pick<OwnProfile, "plan" | "subscription">) {
  const [t, tNav, tBilling, locale] = await Promise.all([
    getTranslations("profile"),
    getTranslations("nav"),
    getTranslations("billing"),
    getLocale(),
  ]);
  const name = tBilling(`plan.${plan.plan}.name`);
  const until = plan.expiresAt && {
    date: formatLongDate(zurichDayKey(plan.expiresAt.toISOString()), locale),
  };
  const ends = subscription?.cancel_at_period_end;

  let term: string | null = null;
  if (until && plan.source === "admin_comp") term = t("planGift", until);
  else if (until && ends) term = t("planEnds", until);
  else if (until) term = t(subscription?.status === "trialing" ? "planTrial" : "planRenews", until);

  return (
    <Fact
      id="billing"
      label={tNav("subscription")}
      end={
        <TextLink href="/pricing">
          {t("planView")}
          <span className="sr-only">: {tNav("subscription")}</span>
        </TextLink>
      }
    >
      {Number.isFinite(plan.limit)
        ? t("planQuota", { plan: name, count: plan.limit })
        : t("planUnlimited", { plan: name })}
      <span className="block text-[17px] text-mute">
        {t("planUsed", { count: plan.used })} {term}
      </span>
      {plan.source === "stripe" && subscription?.status === "past_due" ? (
        <span className="block text-[17px] text-accent">{t("planUnpaid")}</span>
      ) : null}
      {subscription?.stripe_customer_id ? (
        <span className="block pt-3">
          <BillingPortalButton />
        </span>
      ) : null}
    </Fact>
  );
}

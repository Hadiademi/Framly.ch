"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Segments } from "@/components/kit/choice";
import { StripeButton } from "@/components/stripe-button";
import { buttonClass } from "@/components/ui/button";
import { createCheckoutSession, createPortalSession } from "@/lib/actions/billing";
import {
  PLAN_FEATURE_MATRIX,
  type Interval,
  type PaidPlan,
  type Plan,
  type PlanFeatureRow,
} from "@/lib/billing/plans";
import s from "./pricing-cards.module.css";

/** Who looks at the prices, decided on the server: it makes the buttons. */
export type PricingViewer =
  | { kind: "anon" }
  | { kind: "client" }
  | { kind: "photographerFree" }
  | { kind: "photographerEntitled"; currentPlan: Plan }
  /** A gifted plan; `until` is ready to read ("7. Januar 2027"). */
  | { kind: "photographerComp"; currentPlan: Plan; until: string | null };

const ENDLESS_ROWS = 10;

/** One light per offer and month; without a limit they fade into the night. */
function Lights({ quota }: { quota: number }) {
  if (Number.isFinite(quota)) {
    return (
      <div className={s.lights}>
        {Array.from({ length: quota }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    );
  }
  return (
    <div className={s.lights}>
      {Array.from({ length: ENDLESS_ROWS * 8 }, (_, i) => {
        const fromBottom = ENDLESS_ROWS - 1 - Math.floor(i / 8);
        const opacity = Math.max(0.12, 1 - (fromBottom / (ENDLESS_ROWS - 1)) ** 1.5);
        return <i key={i} style={{ opacity: opacity.toFixed(2) }} />;
      })}
    </div>
  );
}

export function PricingCards({
  viewer,
  yearlyAvailable,
}: {
  viewer: PricingViewer;
  yearlyAvailable: boolean;
}) {
  // PLAN_FEATURE_MATRIX has the full keys ("billing.plan.…").
  const t = useTranslations("billing");
  const label = (key: string) => t(key.replace(/^billing\./, ""));
  const [interval, setInterval] = useState<Interval>("monthly");

  function action(row: PlanFeatureRow) {
    const plan = label(row.nameI18nKey);
    const free = row.plan === "free";

    if (viewer.kind === "client") return null;
    if (viewer.kind === "anon") {
      return (
        <Link
          href={{ pathname: "/register", query: { role: "photographer" } }}
          className={buttonClass("secondary", "lg")}
        >
          {t("pricing.ctaStart", { plan })}
        </Link>
      );
    }

    const current = viewer.kind === "photographerFree" ? "free" : viewer.currentPlan;
    if (row.plan === current) {
      return (
        <>
          <p className={s.current}>{t("pricing.ctaCurrent")}</p>
          {viewer.kind === "photographerEntitled" ? (
            <StripeButton open={createPortalSession} link>
              {t("pricing.ctaManage")}
            </StripeButton>
          ) : viewer.kind === "photographerComp" && viewer.until ? (
            <p className="text-mute">{t("pricing.compNote", { date: viewer.until })}</p>
          ) : null}
        </>
      );
    }

    // A gifted account has no customer at Stripe, and the checkout refuses it
    // until the gift ends.
    if (viewer.kind === "photographerComp") return null;

    // Whoever pays already changes plans in Stripe's customer portal, which
    // also settles what is left of the month; the checkout would refuse.
    if (viewer.kind === "photographerEntitled") {
      return (
        <StripeButton open={createPortalSession} variant="secondary" size="lg">
          {t("pricing.ctaSwitch", { plan })}
        </StripeButton>
      );
    }

    return free ? null : (
      <StripeButton
        open={() => createCheckoutSession(row.plan as PaidPlan, interval)}
        variant="secondary"
        size="lg"
      >
        {t("pricing.ctaChoose", { plan })}
      </StripeButton>
    );
  }

  return (
    <>
      {yearlyAvailable ? (
        <Segments
          label={t("pricing.interval")}
          value={interval}
          choices={[
            { value: "monthly", label: t("pricing.intervalMonthly") },
            { value: "yearly", label: t("pricing.intervalYearly") },
          ]}
          onPick={(value) => setInterval(value as Interval)}
        />
      ) : null}
      <div className={s.plans}>
        {PLAN_FEATURE_MATRIX.map((row) => {
          const yearly = interval === "yearly" && row.priceChfYearly !== null;
          const price = (yearly ? row.priceChfYearly : row.priceChfMonthly) ?? 0;
          return (
            <section
              key={row.plan}
              data-testid={`pricing-card-${row.plan}`}
              aria-label={label(row.nameI18nKey)}
              className={s.plan}
            >
              <div className={s.sky} aria-hidden="true">
                <Lights quota={row.monthlyBidQuota} />
              </div>
              <h2 className={s.quota}>{label(`billing.plan.${row.plan}.feature.quota`)}</h2>
              <p className="text-mute">{t("pricing.perMonth")}</p>
              <p className="pt-[14px] font-medium lg:pt-[26px]">{label(row.nameI18nKey)}</p>
              <p className="tabular text-[22px] leading-[30px]">
                CHF&nbsp;{price}
                {price > 0 ? (
                  <span className="text-mute">
                    {" "}
                    {t(yearly ? "pricing.perYear" : "pricing.perMonth")}
                  </span>
                ) : null}
              </p>
              <ul className="pb-[26px] pt-[18px] text-mute">
                {row.featureI18nKeys
                  .filter((key) => !key.endsWith(".quota"))
                  .map((key) => (
                    <li key={key} className="py-1">
                      {label(key)}
                    </li>
                  ))}
              </ul>
              <div className="mt-auto w-full">{action(row)}</div>
            </section>
          );
        })}
      </div>
    </>
  );
}

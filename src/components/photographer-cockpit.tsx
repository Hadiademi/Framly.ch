import { useTranslations } from "next-intl";
import { Fact, Facts, Row, Rows } from "@/components/kit/rows";
import { Heading, HeadRow, Section, TextLink } from "@/components/kit/text";
import type { Plan } from "@/lib/billing/plans";

/**
 * What the photographer's plan does for them, and quietly, what the next one
 * would add. Two principles:
 *  1. Paying tiers are reminded what they get: when the invoice comes, the
 *     list is already familiar.
 *  2. Free and Basic see what is missing as a plain sentence, never as fake
 *     numbers, and it never stands in the way of the work.
 * Everything is computed by the page and passed down.
 */
export function PhotographerCockpit({
  tier,
  quotaLimit,
  benchmark,
  ownRate,
  viewers,
}: {
  tier: Plan;
  /** Infinity for Premium. */
  quotaLimit: number;
  /** Premium only: the platform's median acceptance rate (0..1), null while
   *  there are too few photographers to compare without naming one. */
  benchmark: number | null;
  /** Own acceptance rate (0..1), null without offers. */
  ownRate: number | null;
  /** Premium only: clients with an open shoot who looked at the profile. */
  viewers: {
    viewer_name: string;
    viewer_city: string | null;
    view_count: number;
    shoot_id: string;
    shoot_title: string;
    /** Its day is still ahead: the title leads to an offer. */
    takesOffers: boolean;
  }[];
}) {
  const t = useTranslations("home.cockpit");
  const tPlan = useTranslations("billing.plan");
  const paid = tier === "standard" || tier === "premium";
  const premium = tier === "premium";

  return (
    <>
      {/* Only clients who are looking for someone right now are named; their
          shoot rides along: one step from "they looked" to an offer. */}
      {premium ? (
        <Section data-testid="cockpit-viewers">
          <Heading second={t("viewersSecond")} className="pb-7">
            {t("viewersTitle")}
          </Heading>
          {viewers.length > 0 ? (
            <Rows>
              {viewers.map((v) => (
                <Row
                  key={v.shoot_id}
                  title={v.viewer_name}
                  details={[v.viewer_city, t("viewed", { count: v.view_count })]
                    .filter(Boolean)
                    .join(", ")}
                  end={
                    v.takesOffers ? (
                      <TextLink href={`/shoots/${v.shoot_id}`}>{v.shoot_title}</TextLink>
                    ) : (
                      <p className="text-mute">{v.shoot_title}</p>
                    )
                  }
                />
              ))}
            </Rows>
          ) : (
            <p className="max-w-[34em] text-mute">{t("viewersEmpty")}</p>
          )}
        </Section>
      ) : null}

      <Section data-testid="photographer-cockpit">
        <HeadRow align="end">
          <Heading
            second={
              Number.isFinite(quotaLimit) ? t("quota", { limit: quotaLimit }) : t("quotaEndless")
            }
          >
            {t("title", { plan: tPlan(`${tier}.name`) })}
          </Heading>
          <TextLink href="/pricing">{t(premium ? "seePlan" : "seePlans")}</TextLink>
        </HeadRow>
        <Facts>
          <Fact label={t("alerts")}>
            <Perk active={paid}>
              {t(paid ? "alertsActive" : tier === "basic" ? "alertsDaily" : "alertsInApp")}
            </Perk>
          </Fact>
          <Fact label={t("placement")}>
            <Perk active={paid}>
              {t(premium ? "placementTop" : paid ? "placementHigher" : "placementLocked")}
            </Perk>
          </Fact>
          {paid ? null : (
            <Fact label={t("views")} data-testid="cockpit-views-locked">
              <Perk>{t("viewsLocked")}</Perk>
            </Fact>
          )}
          <Fact label={t("benchmark")}>
            <Perk active={premium && benchmark !== null && ownRate !== null}>
              {!premium
                ? t("benchmarkLocked")
                : benchmark === null || ownRate === null
                  ? t("benchmarkCollecting")
                  : t("benchmarkValue", {
                      own: Math.round(ownRate * 100),
                      median: Math.round(benchmark * 100),
                    })}
            </Perk>
          </Fact>
          {premium ? null : (
            <Fact label={t("viewers")}>
              <Perk>{t("viewersLocked")}</Perk>
            </Fact>
          )}
        </Facts>
      </Section>
    </>
  );
}

/** Black for what the plan already does, grey for what it does not yet. */
function Perk({ active = false, children }: { active?: boolean; children: React.ReactNode }) {
  return <span className={active ? undefined : "text-mute"}>{children}</span>;
}

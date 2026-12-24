import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Fact, Facts } from "@/components/kit/rows";
import { actionsClass, Heading, Section, TextLink, Title } from "@/components/kit/text";
import { PricingCards, type PricingViewer } from "@/components/pricing-cards";
import { getProfile } from "@/lib/auth";
import { getEntitlement } from "@/lib/billing/entitlements";
import { hasYearlyPrices } from "@/lib/billing/plans";
import { zurichDateString } from "@/lib/billing/zurich";
import { formatLongDate } from "@/lib/format";
import { postShootHref } from "@/lib/post-shoot-href";
import { buildAlternates } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

// Viewer-dependent CTA (anon/client/photographer, current plan, comp expiry)
// — never statically cached.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    // pricingTitle is a full standalone title (already includes "— Framly",
    // per the brief's verbatim copy) — bypass the root layout's "%s — Framly"
    // template the same way the homepage does, or the suffix would double up.
    title: { absolute: t("pricingTitle") },
    description: t("pricingDescription"),
    alternates: buildAlternates(locale, "/pricing"),
  };
}

async function resolveViewer(locale: string): Promise<PricingViewer> {
  const profile = await getProfile();
  if (!profile) return { kind: "anon" };
  if (profile.role !== "photographer") return { kind: "client" };

  const supabase = await createClient();
  const { isActive, source, plan, expiresAt } = await getEntitlement(supabase, profile.id);

  if (!isActive) return { kind: "photographerFree" };
  if (source !== "admin_comp") return { kind: "photographerEntitled", currentPlan: plan };
  return {
    kind: "photographerComp",
    currentPlan: plan,
    until: expiresAt && formatLongDate(zurichDateString(expiresAt), locale),
  };
}

const FACTS = ["trial", "switch", "commission", "payment", "currency"] as const;

export default async function PricingPage() {
  const locale = await getLocale();
  const [viewer, t, tLanding] = await Promise.all([
    resolveViewer(locale),
    getTranslations("billing.pricing"),
    getTranslations("landing"),
  ]);
  const showClientNote = viewer.kind === "anon" || viewer.kind === "client";

  return (
    <div data-night="page">
      <Section space="top">
        <Title second={t("subheading")}>{t("heading")}</Title>
        {showClientNote ? (
          <p data-testid="pricing-client-note" className={`${actionsClass} gap-y-0 pt-5`}>
            <span className="text-mute">{t("clientNote")}</span>
            <TextLink href={postShootHref(viewer.kind === "client" ? "client" : null)}>
              {tLanding("cta")}
            </TextLink>
          </p>
        ) : null}
      </Section>

      <Section space="none">
        <PricingCards viewer={viewer} yearlyAvailable={hasYearlyPrices()} />
      </Section>

      <Section
        data-testid="pricing-facts"
        className="grid gap-x-6 gap-y-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <Heading second={t("trialSecond")}>{t("trialTitle")}</Heading>
        <Facts>
          {FACTS.map((fact) => (
            <Fact key={fact} label={t(`facts.${fact}.label`)}>
              {t(`facts.${fact}.text`)}
            </Fact>
          ))}
        </Facts>
      </Section>
    </div>
  );
}

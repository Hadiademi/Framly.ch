import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect, Link } from "@/i18n/navigation";
import { Heading, linkClass, Section, Title } from "@/components/kit/text";
import { OfferRows } from "@/components/offer-rows";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getProfile } from "@/lib/auth";
import { zurichDateString } from "@/lib/billing/zurich";
import { formatCHF } from "@/lib/format";
import { getMyOffers, getOfferExtras } from "@/lib/my-offers";
import { NOINDEX } from "@/lib/seo-indexing";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

/** Further back the past ones are folded away. */
const OVER_SHOWN = 6;

export default async function MyBidsPage() {
  const [profile, locale] = await Promise.all([getProfile(), getLocale()]);

  if (!profile) {
    redirect({ href: "/login", locale });
    return null;
  }

  if (profile.role !== "photographer") {
    redirect({ href: "/home", locale });
    return null;
  }

  const [t, supabase] = await Promise.all([getTranslations("myBids"), createClient()]);
  const now = new Date();
  const today = zurichDateString(now);
  const offers = await getMyOffers(supabase, profile.id, today);

  if (offers.length === 0) {
    return (
      <Section space="top">
        <Title second={t("none")}>{t("title")}</Title>
        <EmptyState
          description={t("empty")}
          action={
            <Link href="/shoots" className={buttonClass("primary", "lg")}>
              {t("browseCta")}
            </Link>
          }
        />
      </Section>
    );
  }

  const extras = await getOfferExtras(supabase, offers, profile.id);
  const waiting = offers.filter((o) => o.stage === "waiting");
  const booked = offers
    .filter((o) => o.stage === "booked")
    .sort((a, b) => (a.shoot?.shoot_date ?? "").localeCompare(b.shoot?.shoot_date ?? ""));
  const over = offers.filter((o) => o.stage !== "waiting" && o.stage !== "booked");
  const won = offers.filter((o) => o.status === "accepted");
  const parts = [
    { key: "waiting", offers: waiting },
    { key: "booked", offers: booked },
    { key: "over", offers: over },
  ] as const;

  return (
    <>
      <Section space="top">
        <Title second={t("summary", { waiting: waiting.length, booked: booked.length })}>
          {t("title")}
        </Title>
        {won.length > 0 ? (
          <p className="pt-5 text-mute">
            {t("won", {
              won: won.length,
              total: offers.length,
              sum: formatCHF(won.reduce((sum, o) => sum + o.amount_chf, 0)),
            })}
          </p>
        ) : null}
      </Section>

      <div data-testid="my-bids-list">
        {parts
          .filter((part) => part.offers.length > 0)
          .map((part, i) => (
            <Section key={part.key} space={i === 0 ? "near" : "gap"}>
              <Heading className="pb-[22px]">{t(part.key)}</Heading>
              <OfferRows
                offers={part.key === "over" ? part.offers.slice(0, OVER_SHOWN) : part.offers}
                extras={extras}
                now={now}
                today={today}
              />
              {part.key === "over" && part.offers.length > OVER_SHOWN ? (
                <details>
                  <summary className={`${linkClass} mt-3 cursor-pointer list-none`}>
                    {t("older", { count: part.offers.length - OVER_SHOWN })}
                  </summary>
                  <div className="pt-3">
                    <OfferRows
                      offers={part.offers.slice(OVER_SHOWN)}
                      extras={extras}
                      now={now}
                      today={today}
                    />
                  </div>
                </details>
              ) : null}
            </Section>
          ))}
      </div>
    </>
  );
}

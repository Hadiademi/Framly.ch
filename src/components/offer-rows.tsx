import { useLocale, useTranslations } from "next-intl";
import { Row, Rows } from "@/components/kit/rows";
import { ShootPicture } from "@/components/kit/shoot-picture";
import { amountClass, TextLink } from "@/components/kit/text";
import { budgetText, reliefText, whenText } from "@/components/kit/words";
import { formatCHF } from "@/lib/format";
import { locate } from "@/lib/locate";
import type { MyOffer, OfferExtras } from "@/lib/my-offers";
import { whenWords } from "@/lib/when";

/**
 * Offers of one photographer: the shoot, the price, and what comes next.
 * `today` is the Swiss calendar day.
 */
export function OfferRows({
  offers,
  extras,
  now,
  today,
}: {
  offers: readonly MyOffer[];
  extras: OfferExtras;
  now: Date;
  today: string;
}) {
  const t = useTranslations("myBids");
  const tKit = useTranslations("kit");
  const locale = useLocale();

  return (
    <Rows>
      {offers.map((offer) => {
        const { shoot, about, stage } = offer;
        const conversation = shoot ? extras.conversations.get(shoot.id) : undefined;
        const sent = t("sent", whenWords(offer.created_at, now, locale));
        return (
          <Row
            key={offer.id}
            data-testid={`my-bid-${offer.id}`}
            picture={
              <ShootPicture
                url={shoot ? extras.covers.get(shoot.id) : null}
                place={about ? locate(about.location_city, about.canton).place : null}
                label={about ? reliefText(tKit, about.location_city) : undefined}
              />
            }
            title={about?.title ?? t("goneTitle")}
            href={shoot ? `/shoots/${shoot.id}` : undefined}
            details={
              about ? `${about.location_city}, ${whenText(tKit, locale, about)}` : sent
            }
            end={
              <>
                <p className={amountClass}>{formatCHF(offer.amount_chf)}</p>
                {stage === "waiting" ? (
                  <TextLink href={`/shoots/${offer.shoot_id}`}>{t("change")}</TextLink>
                ) : stage === "booked" ? null : (
                  <p className="text-mute">{t(`stage.${stage}`)}</p>
                )}
                {conversation && (stage === "booked" || conversation.unread > 0) ? (
                  <TextLink href={`/messages/${conversation.id}`}>
                    {conversation.unread > 0
                      ? t("unread", { count: conversation.unread })
                      : t("write")}
                  </TextLink>
                ) : null}
              </>
            }
          >
            {shoot && stage === "waiting" ? (
              <p className="text-mute">
                {sent} {t("budget", { range: budgetText(tKit, shoot.budget_min_chf, shoot.budget_max_chf) })}
              </p>
            ) : shoot && stage === "booked" && shoot.shoot_date < today ? (
              <p className="text-mute">{t("dayOver")}</p>
            ) : null}
          </Row>
        );
      })}
    </Rows>
  );
}

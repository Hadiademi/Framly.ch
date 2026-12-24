import { useLocale, useTranslations } from "next-intl";
import { Row } from "@/components/kit/rows";
import { ShootPicture } from "@/components/kit/shoot-picture";
import { RatingDots } from "@/components/kit/steps";
import { TextLink } from "@/components/kit/text";
import { budgetText, ratingText, reliefText, whenText } from "@/components/kit/words";
import type { ClientShoot } from "@/lib/client-shoots";
import { formatLongDate } from "@/lib/format";
import { isOver } from "@/lib/shoot-stage";

/** One of the client's own shoots in a list: where it stands and the next step. */
export function ClientShootRow({ shoot }: { shoot: ClientShoot }) {
  const tKit = useTranslations("kit");
  const locale = useLocale();
  const { stage } = shoot;

  const details = [shoot.location_city];
  if (isOver(stage)) {
    details.push(formatLongDate(shoot.shoot_date, locale));
  } else {
    details.push(
      whenText(tKit, locale, shoot),
      stage === "booked" || stage === "finish"
        ? tKit("hours", { hours: shoot.duration_hours })
        : budgetText(tKit, shoot.budget_min_chf, shoot.budget_max_chf)
    );
  }

  return (
    <Row
      data-testid={`my-shoot-${shoot.id}`}
      picture={
        <ShootPicture
          url={shoot.cover}
          place={shoot.location.place}
          label={reliefText(tKit, shoot.location_city)}
        />
      }
      title={shoot.title}
      href={`/shoots/${shoot.id}`}
      details={details.join(", ")}
      end={<Standing shoot={shoot} />}
    />
  );
}

function Standing({ shoot }: { shoot: ClientShoot }) {
  const t = useTranslations("myShoots");
  const tKit = useTranslations("kit");
  const page = `/shoots/${shoot.id}`;
  const bookedWith = shoot.booked ? t("bookedWith", { name: shoot.booked.name }) : t("booked");

  switch (shoot.stage) {
    case "offers":
      return (
        <>
          <p>{t("offers", { count: shoot.offers })}</p>
          <TextLink href={page}>{t("compare", { count: shoot.offers })}</TextLink>
        </>
      );
    case "waiting":
      return (
        <>
          <p>{shoot.invited > 0 ? t("invited", { count: shoot.invited }) : t("noOffer")}</p>
          <TextLink
            href={`${page}#einladen`}
            data-testid={`find-photographers-cta-${shoot.id}`}
          >
            {t("invite")}
          </TextLink>
        </>
      );
    case "expired":
      return (
        <>
          <p>{t("expired")}</p>
          <TextLink href={`${page}/edit`}>{t("changeDate")}</TextLink>
        </>
      );
    case "blocked":
      return <p>{t("blocked")}</p>;
    case "finish":
      return (
        <>
          <p>{bookedWith}</p>
          <TextLink href={page}>{t("complete")}</TextLink>
        </>
      );
    case "booked":
      return (
        <>
          <p>{bookedWith}</p>
          {shoot.conversation ? (
            <TextLink href={`/messages/${shoot.conversation.id}`}>
              {shoot.conversation.unread > 0
                ? t("unread", { count: shoot.conversation.unread })
                : t("write")}
            </TextLink>
          ) : null}
        </>
      );
    case "review":
      return (
        <>
          <p>{t("completed")}</p>
          <TextLink href={page}>{t("review")}</TextLink>
        </>
      );
    case "done":
      return (
        <>
          <p className="pb-1.5">{t("completed")}</p>
          {shoot.rating === null ? null : (
            <RatingDots value={shoot.rating} label={ratingText(tKit, shoot.rating)} />
          )}
        </>
      );
    case "cancelled":
      return <p>{t("cancelled")}</p>;
  }
}

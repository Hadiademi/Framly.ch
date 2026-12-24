import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MapDot, MapTag, MIDDLE, spreadDots, SwissMap } from "@/components/kit/map";
import { actionsClass, Section, TextLink, Title } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { kmBetween } from "@/lib/locate";
import { reachedPhotographers } from "@/lib/nearby-photographers";
import type { ShootDetail } from "./data";
import s from "./shoot.module.css";

/** Somebody further away than this is not "around" the place. */
const AROUND_KM = 120;

/** Right after the form: the shoot is online, and these are the people it has reached. */
export async function PublishedView({
  shoot,
  emails,
  warning,
}: {
  shoot: ShootDetail;
  /** The client gets an email for every offer (their own setting). */
  emails: boolean;
  /** Photos that could not be uploaded. */
  warning: ReactNode;
}) {
  const [t, reached] = await Promise.all([
    getTranslations("shootDetail.published"),
    reachedPhotographers(shoot),
  ]);
  const { place } = shoot.location;
  const near = reached.every(({ location }) => {
    const km = kmBetween(location, shoot.location);
    return km !== null && km <= AROUND_KM;
  });
  const lights = spreadDots(reached.map((p) => ({ id: p.profile_id, place: p.location.place })));

  return (
    <div data-night="page">
      <Section space="none">
        <div className={s.online}>
          <div className={s.onlineWords}>
            <Title
              second={
                reached.length > 0
                  ? t("reached", {
                      count: reached.length,
                      place: shoot.location_city,
                      near: near ? "yes" : "no",
                    })
                  : t("reachedNobody")
              }
            >
              {t("title")}
            </Title>
            <p className="max-w-[24em] text-mute">{t(emails ? "text" : "textNoEmail")}</p>
            {warning}
            <div className={`${actionsClass} max-lg:flex-col max-lg:items-stretch max-lg:text-center`}>
              <Link href={`/shoots/${shoot.id}#einladen`} className={buttonClass("primary", "lg")}>
                {t("invite")}
              </Link>
              <TextLink href={`/shoots/${shoot.id}`} className="max-lg:text-center">
                {t("toShoot")}
              </TextLink>
            </div>
          </div>
          <SwissMap focus={place ?? MIDDLE} label={t("map")} height={320}>
            {lights.map((light, i) => (
              <MapDot key={light.id} place={light.place} lit delay={0.5 + i * 0.22} />
            ))}
            {place ? (
              <>
                <MapDot place={place} kind="here" />
                <MapTag place={place}>{shoot.title}</MapTag>
              </>
            ) : null}
          </SwissMap>
        </div>
      </Section>
    </div>
  );
}

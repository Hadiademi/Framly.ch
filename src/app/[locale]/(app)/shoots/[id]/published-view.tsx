import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MapDot, MapTag, MIDDLE, spreadDots, SwissMap } from "@/components/kit/map";
import { actionsClass, Section, TextLink, Title } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { kmBetween } from "@/lib/locate";
import { reachedPhotographers } from "@/lib/nearby-photographers";
import { createClient } from "@/lib/supabase/server";
import type { ShootDetail } from "./data";
import s from "./shoot.module.css";

/** Somebody further away than this is not "around" the place. */
const AROUND_KM = 120;

/** Whom the form asked, and whether the invitation is really there. */
async function askedPhotographer(shootId: string, id: string) {
  const supabase = await createClient();
  const [{ data: person }, { data: invitation }] = await Promise.all([
    supabase.from("profiles").select("id, display_name").eq("id", id).maybeSingle(),
    supabase
      .from("shoot_invitations")
      .select("id")
      .eq("shoot_id", shootId)
      .eq("photographer_id", id)
      .maybeSingle(),
  ]);
  return person && { id: person.id, name: person.display_name, invited: !!invitation };
}

/** Right after the form: the shoot is online, and these are the people it has reached. */
export async function PublishedView({
  shoot,
  emails,
  askedId,
  warning,
}: {
  shoot: ShootDetail;
  /** The client gets an email for every offer (their own setting). */
  emails: boolean;
  /** The photographer whose profile the order began on. */
  askedId: string | null;
  /** Photos that could not be uploaded. */
  warning: ReactNode;
}) {
  const [t, reached, asked] = await Promise.all([
    getTranslations("shootDetail.published"),
    reachedPhotographers(shoot),
    askedId ? askedPhotographer(shoot.id, askedId) : null,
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
            {asked ? (
              <p className="max-w-[24em]" data-testid="published-asked">
                {t(asked.invited ? "asked" : "askedNot", { name: asked.name })}{" "}
                {asked.invited ? null : (
                  <Link
                    href={`/photographers/${asked.id}`}
                    className="underline underline-offset-4 hover:text-accent"
                  >
                    {t("askedProfile")}
                  </Link>
                )}
              </p>
            ) : null}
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

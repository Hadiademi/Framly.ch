import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { actionsClass, Heading, Section, TextLink, Title } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { loginHref } from "@/lib/login-next";
import type { ShootDetail } from "./data";
import { Brief } from "./parts";

/**
 * Booked, over or taken down: only the people in it get to see it, and one of
 * them may be standing here without being signed in (from an e-mail). It says
 * the same for a shoot that never existed.
 */
export async function NotPublicView({ id }: { id: string }) {
  const t = await getTranslations("shootDetail.visitor");
  return (
    <Section space="top">
      <Title second={t("notPublicSecond")}>{t("notPublic")}</Title>
      <div className={`${actionsClass} pt-7`}>
        <Link href={loginHref(`/shoots/${id}`)} className={buttonClass("primary", "lg")}>
          {t("signIn")}
        </Link>
        <TextLink href="/shoots">{t("openShoots")}</TextLink>
      </div>
    </Section>
  );
}

/** The page for people without an account and for other clients: to look at. */
export async function VisitorView({
  shoot,
  signedIn,
}: {
  shoot: ShootDetail;
  signedIn: boolean;
}) {
  const t = await getTranslations("shootDetail.visitor");
  return (
    <>
      <Brief shoot={shoot} second={shoot.location_city} />
      <Section>
        <Heading second={t(signedIn ? "clientSecond" : "second")}>
          {t(signedIn ? "clientTitle" : "title")}
        </Heading>
        <div className={`${actionsClass} pt-7`}>
          {signedIn ? (
            <Link href="/shoots/new" className={buttonClass("primary", "lg")}>
              {t("create")}
            </Link>
          ) : (
            <>
              <Link href={loginHref(`/shoots/${shoot.id}`)} className={buttonClass("primary", "lg")}>
                {t("signIn")}
              </Link>
              <TextLink href={{ pathname: "/register", query: { role: "photographer" } }}>
                {t("join")}
              </TextLink>
            </>
          )}
        </div>
      </Section>
    </>
  );
}

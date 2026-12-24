import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { actionsClass, Heading, Section, TextLink } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import type { ShootDetail } from "./data";
import { Brief } from "./parts";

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
              <Link href="/login" className={buttonClass("primary", "lg")}>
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

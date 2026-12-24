import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { actionsClass, Section, TextLink, Title } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";

/** What a missing page says, with the app's header around it or without. */
export async function NotFoundContent() {
  const t = await getTranslations({ locale: await getLocale(), namespace: "states" });
  return (
    <Section space="gap">
      <Title second={t("notFoundBody")}>{t("notFoundTitle")}</Title>
      <div className={`${actionsClass} pt-10`}>
        <Link href="/" className={buttonClass("primary", "lg")}>
          {t("notFoundHome")}
        </Link>
        <TextLink href="/photographers">{t("notFoundPhotographers")}</TextLink>
      </div>
    </Section>
  );
}

import { useTranslations } from "next-intl";
import { Heading, leadClass, Section, Title } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * Shown instead of the order form to a photographer: on /shoots/new when
 * signed in as one, and inside the form when the email code turns out to
 * belong to a photographer account. Only clients post orders; photographers
 * send offers, so the way on is the open shoots.
 */
export function PhotographerCannotPost({
  headingLevel = "h1",
}: {
  /** h2 inside the form, where the step heading is already the h1. */
  headingLevel?: "h1" | "h2";
}) {
  const t = useTranslations("shootAccount");
  const content = (
    <>
      <p className={`${leadClass} pb-8 pt-5 text-mute`}>{t("photographerText")}</p>
      <Link href="/shoots" className={buttonClass("primary", "lg")}>
        {t("photographerLink")}
      </Link>
    </>
  );
  return headingLevel === "h1" ? (
    <Section space="top" data-testid="photographer-cannot-post">
      <Title>{t("photographerTitle")}</Title>
      {content}
    </Section>
  ) : (
    <div data-testid="photographer-cannot-post">
      <Heading>{t("photographerTitle")}</Heading>
      {content}
    </div>
  );
}

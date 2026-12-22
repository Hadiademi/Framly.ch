import { useTranslations } from "next-intl";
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
  const Heading = headingLevel;
  return (
    <section
      data-testid="photographer-cannot-post"
      className="mx-auto flex max-w-xl flex-col items-start gap-4"
    >
      <Heading
        className={
          headingLevel === "h1"
            ? "text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl"
            : "text-xl font-semibold tracking-tight text-ink"
        }
      >
        {t("photographerTitle")}
      </Heading>
      <p className="text-[15px] leading-relaxed text-mute">
        {t("photographerText")}
      </p>
      <Link
        href="/shoots"
        className="press mt-2 inline-flex min-h-[44px] items-center bg-ink px-6 py-3 text-sm font-medium text-paper"
      >
        {t("photographerLink")}
      </Link>
    </section>
  );
}

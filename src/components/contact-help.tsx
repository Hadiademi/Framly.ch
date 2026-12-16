import { useTranslations } from "next-intl";
import { CONTACT_EMAIL } from "@/lib/contact";

/**
 * "Prefer a person?" line for clients who would rather write than fill in the
 * form. Email only, on purpose: no phone number is offered here.
 */
export function ContactHelp({ className = "" }: { className?: string }) {
  const t = useTranslations("clientHelp");
  return (
    <div
      data-testid="contact-help"
      className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 ${className}`}
    >
      <p className="text-[15px] text-mute">
        <span className="font-medium text-ink">{t("contactTitle")}</span>{" "}
        {t("contactText")}
      </p>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="press inline-flex min-h-[44px] items-center text-[15px] font-medium text-ink underline underline-offset-4 hover:text-accent"
      >
        {CONTACT_EMAIL}
      </a>
    </div>
  );
}

import { useTranslations } from "next-intl";
import { linkClass } from "@/components/kit/text";
import { CONTACT_EMAIL } from "@/lib/contact";

/**
 * "Prefer a person?" line for clients who would rather write than fill in the
 * form. Email only, on purpose: no phone number is offered here.
 */
export function ContactHelp() {
  const t = useTranslations("clientHelp");
  return (
    <p data-testid="contact-help" className="text-mute">
      <span className="font-medium text-ink">{t("contactTitle")}</span> {t("contactText")}{" "}
      <a href={`mailto:${CONTACT_EMAIL}`} className={`${linkClass} text-ink`}>
        {CONTACT_EMAIL}
      </a>
    </p>
  );
}

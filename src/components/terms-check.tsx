"use client";

import { useTranslations } from "next-intl";
import { Check } from "@/components/kit/field";
import { Link } from "@/i18n/navigation";

/** "I accept the terms": ticked by hand, as the account records it. */
export function TermsCheck(props: Omit<React.ComponentProps<typeof Check>, "children">) {
  const t = useTranslations("auth");
  const link = (href: string) =>
    function TermsLink(chunks: React.ReactNode) {
      return (
        <Link href={href} target="_blank" className="text-ink underline underline-offset-4">
          {chunks}
        </Link>
      );
    };
  return (
    <Check {...props} className="text-mute">
      {t.rich("termsAgree", { agb: link("/agb"), privacy: link("/datenschutz") })}
    </Check>
  );
}

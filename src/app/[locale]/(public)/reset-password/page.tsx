import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AuthShell } from "@/components/auth-shell";
import ResetPasswordForm from "./reset-password-form";
import { NOINDEX } from "@/lib/seo-indexing";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { robots: NOINDEX };

export default async function ResetPasswordPage() {
  const t = await getTranslations("auth");
  // An account opened with the order form's email code that never chose a
  // password (/auth/confirm sends it here): say why a password is asked for.
  const user = await getSessionUser();
  const firstPassword = user?.app_metadata?.needs_password === true;

  return (
    <AuthShell
      title={firstPassword ? t("setPasswordTitle") : t("resetTitle")}
      subtitle={firstPassword ? t("setPasswordSubtitle") : t("resetSubtitle")}
      tagline={t("tagline")}
      footer={
        <p className="text-[13px] text-mute">
          <Link
            href="/login"
            className="text-ink underline underline-offset-2 hover:opacity-70"
          >
            {t("toLogin")}
          </Link>
        </p>
      }
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}

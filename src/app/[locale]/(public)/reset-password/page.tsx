import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth-shell";
import { TextLink, Title } from "@/components/kit/text";
import { getAuthMapDots } from "@/lib/auth-map";
import ResetPasswordForm from "./reset-password-form";
import { NOINDEX } from "@/lib/seo-indexing";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { robots: NOINDEX };

export default async function ResetPasswordPage() {
  const [t, user, { photographers }] = await Promise.all([
    getTranslations("auth"),
    getSessionUser(),
    getAuthMapDots(),
  ]);
  // An account opened with the order form's email code that never chose a
  // password (/auth/confirm sends it here): say why a password is asked for.
  const firstPassword = user?.app_metadata?.needs_password === true;

  return (
    <AuthShell
      dots={photographers}
      label={photographers.length > 0 ? t("mapPhotographers") : undefined}
    >
      <Title second={t(firstPassword ? "setPasswordSecond" : "resetSecond")}>
        {t(firstPassword ? "setPasswordTitle" : "resetTitle")}
      </Title>
      {firstPassword && <p className="text-mute">{t("setPasswordSubtitle")}</p>}
      <ResetPasswordForm />
      <p>
        <TextLink href="/login">{t("toLogin")}</TextLink>
      </p>
    </AuthShell>
  );
}

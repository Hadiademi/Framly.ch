import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthNotice, AuthShell } from "@/components/auth-shell";
import { TextLink, Title } from "@/components/kit/text";
import { getAuthMapDots } from "@/lib/auth-map";
import ForgotPasswordForm from "./forgot-password-form";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [t, { error }, { photographers }] = await Promise.all([
    getTranslations("auth"),
    searchParams,
    getAuthMapDots(),
  ]);

  return (
    <AuthShell
      dots={photographers}
      label={photographers.length > 0 ? t("mapPhotographers") : undefined}
    >
      <Title second={t("forgotSecond")}>{t("forgotTitle")}</Title>
      {error === "expired" && (
        <AuthNotice tone="error" testId="link-expired-banner">
          {t("linkExpired")}
        </AuthNotice>
      )}
      <ForgotPasswordForm />
      <p>
        <TextLink href="/login">{t("toLogin")}</TextLink>
      </p>
    </AuthShell>
  );
}

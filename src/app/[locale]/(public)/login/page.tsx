import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuthMapDots } from "@/lib/auth-map";
import { AuthNotice, AuthShell } from "@/components/auth-shell";
import { GoogleButton } from "@/components/google-button";
import { linkClass, TextLink, Title } from "@/components/kit/text";
import { GOOGLE_AUTH_ENABLED } from "@/lib/google-auth";
import { readNext } from "@/lib/login-next";
import LoginForm from "./login-form";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    registered?: string;
    confirm?: string;
    error?: string;
    reset?: string;
    next?: string | string[];
  }>;
}) {
  const [locale, user, { registered, confirm, error, reset, next: named }] = await Promise.all([
    getLocale(),
    getSessionUser(),
    searchParams,
  ]);
  const next = readNext(named) ?? "/home";
  if (user) redirect({ href: next, locale });

  const [t, dots] = await Promise.all([getTranslations("auth"), getAuthMapDots()]);

  const notice = registered
    ? t("registeredSuccess")
    : confirm
      ? t("checkEmail")
      : reset
        ? t("passwordUpdated")
        : null;

  return (
    <AuthShell
      dots={dots.photographers}
      label={dots.photographers.length > 0 ? t("mapPhotographers") : undefined}
    >
      {registered || confirm ? (
        <Title second={registered ? t("loginNow") : t("confirmNow")}>{t("welcome")}</Title>
      ) : (
        <Title second={t("loginSecond")}>{t("welcomeBack")}</Title>
      )}
      {notice && <AuthNotice testId="login-notice">{notice}</AuthNotice>}
      {error && (
        <AuthNotice tone="error">
          {error === "expired" ? (
            <>
              {t("linkExpired")}{" "}
              <Link href="/forgot-password" className={linkClass}>
                {t("newLink")}
              </Link>
            </>
          ) : (
            t("genericError")
          )}
        </AuthNotice>
      )}
      <LoginForm next={next} />
      {GOOGLE_AUTH_ENABLED && <GoogleButton next={`/${locale}${next}`} />}
      <div className="flex flex-wrap justify-between gap-x-6">
        <TextLink href="/register">{t("submitRegister")}</TextLink>
        <TextLink href="/forgot-password">{t("forgotLink")}</TextLink>
      </div>
    </AuthShell>
  );
}

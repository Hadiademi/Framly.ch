import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { getSessionUser } from "@/lib/auth";
import { AuthShell } from "@/components/auth-shell";
import RegisterForm from "./register-form";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

// `?role=photographer` preselects the role for links that speak to photographers.
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const locale = await getLocale();
  const user = await getSessionUser();
  if (user) redirect({ href: "/home", locale });

  const [t, { role }] = await Promise.all([getTranslations("auth"), searchParams]);

  return (
    <AuthShell
      eyebrow={t("createAccountEyebrow")}
      title={t("registerTitle")}
      subtitle={t("registerSubtitle")}
      tagline={t("tagline")}
      skipLabel={t("skip")}
      footer={
        <p className="text-[13px] text-mute">
          {t("haveAccount")}{" "}
          <Link
            href="/login"
            className="text-ink underline underline-offset-2 hover:opacity-70 transition-opacity"
          >
            {t("toLogin")}
          </Link>
        </p>
      }
    >
      <RegisterForm defaultRole={role === "photographer" ? "photographer" : "client"} />
    </AuthShell>
  );
}

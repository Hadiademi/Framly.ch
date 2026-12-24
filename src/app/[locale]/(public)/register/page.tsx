import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuthMapDots } from "@/lib/auth-map";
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

  const [{ role }, dots] = await Promise.all([searchParams, getAuthMapDots()]);

  return (
    <RegisterForm
      defaultRole={role === "photographer" ? "photographer" : "client"}
      dots={dots}
    />
  );
}

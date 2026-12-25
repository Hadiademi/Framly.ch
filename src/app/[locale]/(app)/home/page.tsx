import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getProfile } from "@/lib/auth";
import { NOINDEX } from "@/lib/seo-indexing";
import { ClientHome } from "./client-home";
import { PhotographerHome } from "./photographer-home";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [profile, locale] = await Promise.all([getProfile(), getLocale()]);

  if (!profile) {
    redirect({ href: "/login", locale });
    return null;
  }
  return profile.role === "client" ? (
    <ClientHome profile={profile} />
  ) : (
    <PhotographerHome profile={profile} />
  );
}

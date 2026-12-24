import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getProfile, photographerNeedsOnboarding } from "@/lib/auth";
import { NOINDEX } from "@/lib/seo-indexing";
import { ClientHome } from "./client-home";
import { PhotographerHome } from "./photographer-home";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [profile, locale, needsOnboarding] = await Promise.all([
    getProfile(),
    getLocale(),
    photographerNeedsOnboarding(),
  ]);

  if (!profile) {
    redirect({ href: "/login", locale });
    return null;
  }
  if (needsOnboarding) {
    redirect({ href: "/onboarding", locale });
    return null;
  }
  return profile.role === "client" ? (
    <ClientHome profile={profile} />
  ) : (
    <PhotographerHome profile={profile} />
  );
}

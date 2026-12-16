import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getProfile } from "@/lib/auth";
import { ContactHelp } from "@/components/contact-help";
import NewShootForm from "./new-shoot-form";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function NewShootPage() {
  const [profile, locale] = await Promise.all([getProfile(), getLocale()]);

  if (!profile) {
    redirect({ href: "/login", locale });
    return null;
  }

  if (profile.role !== "client") {
    redirect({ href: "/home", locale });
    return null;
  }

  return (
    <>
      <NewShootForm userId={profile.id} />
      <ContactHelp className="mx-auto mt-12 max-w-3xl border-t border-line pt-6" />
    </>
  );
}

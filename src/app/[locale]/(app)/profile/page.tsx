import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getProfile, getSessionUser } from "@/lib/auth";
import { NOINDEX } from "@/lib/seo-indexing";
import { createClient } from "@/lib/supabase/server";
import { ClientAccount } from "./client-account";
import { HashTarget } from "./hash-target";
import { PhotographerAccount } from "./photographer-account";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const [user, account, locale] = await Promise.all([
    getSessionUser(),
    getProfile(),
    getLocale(),
  ]);

  if (!user || !account) {
    redirect({ href: "/login", locale });
    return null;
  }

  let avatarUrl = account.avatar_url;
  if (avatarUrl && !/^https?:\/\//.test(avatarUrl)) {
    const supabase = await createClient();
    avatarUrl = supabase.storage.from("avatars").getPublicUrl(avatarUrl).data.publicUrl;
  }

  const View = account.role === "photographer" ? PhotographerAccount : ClientAccount;
  return (
    <>
      <HashTarget />
      <View user={user} account={account} avatarUrl={avatarUrl} />
    </>
  );
}

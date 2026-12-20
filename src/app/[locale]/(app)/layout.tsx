import { getTranslations } from "next-intl/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SiteFooter } from "@/components/site-footer";
import { AppNav } from "@/components/app-nav";
import { PublicNav } from "@/components/public-nav";
import { FeedbackProvider } from "@/components/ui/feedback-provider";
import { FlashToast } from "@/components/flash-toast";
import { SkipToContent } from "@/components/skip-to-content";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getProfile();

  // Anonymous visitors may browse the public marketplace pages in this group
  // (open shoots, shoot detail, photographer directory) and fill in the order
  // form (shoots/new). Private pages (home, my-shoots, my-bids, profile,
  // onboarding, messages, admin) are gated by middleware, so an anon request
  // never reaches them here.

  // Resolve avatar (stored path or external URL) to a public URL for the nav.
  let avatarUrl: string | null = null;
  if (profile?.avatar_url) {
    const raw = profile.avatar_url;
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      avatarUrl = raw;
    } else {
      const supabase = await createClient();
      avatarUrl = supabase.storage.from("avatars").getPublicUrl(raw).data
        .publicUrl;
    }
  }

  let suspendedBanner: string | null = null;
  if (profile?.is_suspended) {
    const t = await getTranslations("account");
    suspendedBanner = profile.suspension_reason
      ? `${t("suspendedBanner")} ${profile.suspension_reason}`
      : t("suspendedBanner");
  }

  // One tree shape for visitors and signed-in users: only the slots differ,
  // never the position of {children}. Signing in from the order form (email
  // code) re-renders this layout through the server action; a different
  // shape would remount the page and wipe the form the visitor filled in.
  return (
    <FeedbackProvider hasTabBar={!!profile}>
      {profile ? <FlashToast /> : null}
      <div className="min-h-screen bg-paper">
        <SkipToContent />
        {profile ? (
          <AppNav
            role={profile.role as "client" | "photographer"}
            displayName={profile.display_name ?? ""}
            userId={profile.id}
            avatarUrl={avatarUrl}
            isAdmin={profile.is_admin}
          />
        ) : (
          <PublicNav />
        )}
        {suspendedBanner ? (
          <div
            role="alert"
            className="border-b border-red-300 bg-red-50 px-5 py-3 text-center text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            {suspendedBanner}
          </div>
        ) : null}
        <div
          id="main"
          className="mx-auto max-w-7xl px-5 py-10 pb-24 sm:px-8 lg:pb-10"
        >
          {children}
        </div>
        {profile ? (
          // pb clears the fixed mobile tab bar so the legal links stay tappable.
          <div className="pb-20 lg:pb-0">
            <SiteFooter />
          </div>
        ) : (
          // Search traffic lands on these pages (directory, profiles, canton
          // pages, pricing), so Impressum / Datenschutz / AGB must be
          // reachable here too. No mobile tab bar for visitors, so no extra
          // bottom padding.
          <SiteFooter />
        )}
      </div>
    </FeedbackProvider>
  );
}

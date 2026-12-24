import { getTranslations } from "next-intl/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SiteFooter } from "@/components/site-footer";
import { AppNav } from "@/components/app-nav";
import { PublicNav } from "@/components/public-nav";
import { FeedbackProvider } from "@/components/ui/feedback-provider";
import { FlashToast } from "@/components/flash-toast";
import { SkipToContent } from "@/components/skip-to-content";
import { ViewerRoleProvider } from "@/components/viewer-role";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getProfile();
  const role = profile ? (profile.role === "photographer" ? "photographer" : "client") : null;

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
      <div className="app-shell min-h-dvh text-[17px] leading-[1.45]">
        <SkipToContent />
        {profile ? (
          <AppNav
            role={role ?? "client"}
            displayName={profile.display_name ?? ""}
            userId={profile.id}
            avatarUrl={avatarUrl}
            isAdmin={profile.is_admin}
          />
        ) : (
          <PublicNav />
        )}
        {suspendedBanner ? (
          <div role="alert" className="mt-4 bg-accent px-5 py-3.5 text-center text-white">
            {suspendedBanner}
          </div>
        ) : null}
        {/* Pages bring their own width and gutters (kit/text.tsx: Section). */}
        <main id="main" className="overflow-x-clip">
          <ViewerRoleProvider role={role}>{children}</ViewerRoleProvider>
        </main>
        <SiteFooter signedIn={!!profile} />
      </div>
    </FeedbackProvider>
  );
}

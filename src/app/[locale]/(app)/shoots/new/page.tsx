import type { Metadata } from "next";
import { getProfile, getSessionUser } from "@/lib/auth";
import { ContactHelp } from "@/components/contact-help";
import { GOOGLE_AUTH_ENABLED } from "@/components/google-button";
import { PhotographerCannotPost } from "@/components/photographer-cannot-post";
import NewShootForm from "./new-shoot-form";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

// Open to visitors: they fill in the order and sign up at its end with an
// email code (account step in the form). Signed-in clients get the form;
// photographers get a message instead of a silent redirect.
export default async function NewShootPage() {
  const profile = await getProfile();

  if (profile && profile.role !== "client") {
    return <PhotographerCannotPost />;
  }

  // An account created through the email code must set its first password
  // before publishing (createShootAction refuses until then). After a reload
  // the flag on the session user brings that step back.
  const user = profile ? await getSessionUser() : null;
  const needsPassword = user?.app_metadata?.needs_password === true;

  return (
    <>
      <NewShootForm
        userId={profile?.id ?? null}
        needsPassword={needsPassword}
        googleEnabled={GOOGLE_AUTH_ENABLED}
      />
      <ContactHelp className="mx-auto mt-12 max-w-3xl border-t border-line pt-6" />
    </>
  );
}

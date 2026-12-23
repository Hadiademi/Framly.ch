import type { Metadata } from "next";
import { getProfile, getSessionUser } from "@/lib/auth";
import { ContactHelp } from "@/components/contact-help";
import { PhotographerCannotPost } from "@/components/photographer-cannot-post";
import NewShootForm from "./new-shoot-form";
import { GOOGLE_AUTH_ENABLED } from "@/lib/google-auth";
import { NOINDEX } from "@/lib/seo-indexing";
import { CANTONS } from "@/lib/validation/photographer";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

// Open to visitors: they fill in the order and sign up at its end with an
// email code (account step in the form). Signed-in clients get the form;
// photographers get a message instead of a silent redirect.
//
// `ort` and `kanton` prefill the place chosen on the landing page's map.
export default async function NewShootPage({
  searchParams,
}: {
  searchParams: Promise<{ ort?: string | string[]; kanton?: string | string[] }>;
}) {
  const profile = await getProfile();

  if (profile && profile.role !== "client") {
    return <PhotographerCannotPost />;
  }

  // An account created through the email code must set its first password
  // before publishing (createShootAction refuses until then). After a reload
  // the flag on the session user brings that step back.
  const user = profile ? await getSessionUser() : null;
  const needsPassword = user?.app_metadata?.needs_password === true;

  const { ort, kanton } = await searchParams;
  const canton = CANTONS.find((c) => c === kanton);
  const place =
    typeof ort === "string" && ort.trim() && ort.length <= 120 && canton
      ? { locationCity: ort.trim(), canton }
      : null;

  return (
    <>
      <NewShootForm
        place={place}
        userId={profile?.id ?? null}
        needsPassword={needsPassword}
        googleEnabled={GOOGLE_AUTH_ENABLED}
      />
      <ContactHelp className="mx-auto mt-12 max-w-3xl border-t border-line pt-6" />
    </>
  );
}

import type { Metadata } from "next";
import { getProfile, getSessionUser } from "@/lib/auth";
import { ContactHelp } from "@/components/contact-help";
import { Section } from "@/components/kit/text";
import { PhotographerCannotPost } from "@/components/photographer-cannot-post";
import NewShootForm from "./new-shoot-form";
import { GOOGLE_AUTH_ENABLED } from "@/lib/google-auth";
import { getLandingPhotographers } from "@/lib/landing-photographers";
import { NOINDEX } from "@/lib/seo-indexing";
import { shootFormStart } from "@/lib/shoot-form-start";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

// Open to visitors: they fill in the order and sign up at its end with an
// email code (account step in the form). Signed-in clients get the form;
// photographers get a message instead of a silent redirect.
//
// The address can carry a place, an hour and a type (lib/shoot-form-start.ts),
// e.g. what was chosen on the landing page's map.
export default async function NewShootPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await getProfile();

  if (profile && profile.role !== "client") {
    return <PhotographerCannotPost />;
  }

  // An account created through the email code must set its first password
  // before publishing (createShootAction refuses until then). After a reload
  // the flag on the session user brings that step back.
  const [user, params, types] = await Promise.all([
    profile ? getSessionUser() : null,
    searchParams,
    // The photos are an extra: without them the form still works.
    getLandingPhotographers().then(
      (landing) => landing.types,
      () => []
    ),
  ]);

  return (
    <>
      <NewShootForm
        start={shootFormStart(params)}
        types={types}
        userId={profile?.id ?? null}
        needsPassword={user?.app_metadata?.needs_password === true}
        googleEnabled={GOOGLE_AUTH_ENABLED}
      />
      <Section space="near">
        <ContactHelp />
      </Section>
    </>
  );
}

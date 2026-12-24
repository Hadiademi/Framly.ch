import type { Metadata } from "next";
import { z } from "zod";
import { getProfile, getSessionUser } from "@/lib/auth";
import { ContactHelp } from "@/components/contact-help";
import { Section } from "@/components/kit/text";
import { PhotographerCannotPost } from "@/components/photographer-cannot-post";
import NewShootForm from "./new-shoot-form";
import { GOOGLE_AUTH_ENABLED } from "@/lib/google-auth";
import { getLandingPhotographers } from "@/lib/landing-photographers";
import { NOINDEX } from "@/lib/seo-indexing";
import { shootFormStart } from "@/lib/shoot-form-start";
import { createPublicClient } from "@/lib/supabase/public";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

// Open to visitors: they fill in the order and sign up at its end with an
// email code (account step in the form). Signed-in clients get the form;
// photographers get a message instead of a silent redirect.
//
// The address can carry a place, an hour and a type (lib/shoot-form-start.ts),
// e.g. what was chosen on the landing page's map, and with `fuer` the
// photographer whose profile it was opened from: they are asked once the order
// is online.
async function askedPhotographer(id: string | string[] | undefined) {
  if (!z.guid().safeParse(id).success) return null;
  const { data } = await createPublicClient()
    .from("profiles")
    .select("id, display_name")
    .eq("id", id as string)
    .eq("role", "photographer")
    .eq("is_suspended", false)
    .maybeSingle();
  return data && { id: data.id, name: data.display_name };
}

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
  const params = await searchParams;
  const [user, asked, types] = await Promise.all([
    profile ? getSessionUser() : null,
    askedPhotographer(params.fuer),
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
        asked={asked}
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

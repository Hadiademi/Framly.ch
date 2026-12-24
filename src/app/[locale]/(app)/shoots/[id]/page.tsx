import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdminShootActions } from "@/components/admin-shoot-actions";
import { Heading, Section } from "@/components/kit/text";
import { getProfile } from "@/lib/auth";
import { buildAlternates } from "@/lib/seo";
import { NOINDEX } from "@/lib/seo-indexing";
import { createPublicClient } from "@/lib/supabase/public";
import { loadShoot, loadShootAsAdmin, type ShootDetail } from "./data";
import { OwnerView } from "./owner-view";
import { Brief } from "./parts";
import { PhotographerView } from "./photographer-view";
import { NotPublicView, VisitorView } from "./visitor-view";

export const dynamic = "force-dynamic";

const BRIEF_DESCRIPTION_MAX_LENGTH = 160;

function truncate(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  // Public client: metadata must reflect what an anonymous crawler can see,
  // not viewer-specific RLS rows (mirrors the photographer profile page).
  const supabase = createPublicClient();
  const { data: shoot } = await supabase
    .from("shoots")
    .select("title, type, brief")
    .eq("id", id)
    .maybeSingle();

  const tMeta = await getTranslations({ locale, namespace: "meta" });

  if (!shoot) {
    return {
      title: tMeta("shootFallbackTitle"),
      alternates: buildAlternates(locale, `/shoots/${id}`),
      robots: NOINDEX,
    };
  }

  const tShoot = await getTranslations({ locale, namespace: "shoot" });
  const typeLabel = tShoot(`types.${shoot.type}`);

  return {
    title: `${shoot.title} — ${typeLabel}`,
    description: shoot.brief
      ? truncate(shoot.brief, BRIEF_DESCRIPTION_MAX_LENGTH)
      : undefined,
    alternates: buildAlternates(locale, `/shoots/${id}`),
    // A shoot is a client's order (their title and brief): open to visitors,
    // never a search result. Not in the sitemap either.
    robots: NOINDEX,
  };
}

/**
 * A shoot's own page. Everyone may open an open shoot; what it shows depends
 * on who is looking: its client, a photographer, or somebody passing by.
 */
export default async function ShootDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ imgFailed?: string; published?: string; fuer?: string }>;
}) {
  const [{ id }, sp, profile] = await Promise.all([params, searchParams, getProfile()]);
  const shoot = await loadShoot(id);
  if (!shoot) {
    if (!profile) return <NotPublicView id={id} />;
    const hidden = profile.is_admin ? await loadShootAsAdmin(id) : null;
    if (!hidden) notFound();
    return <HiddenShoot shoot={hidden} />;
  }

  return (
    <>
      {profile?.id === shoot.client_id ? (
        <OwnerView
          shoot={shoot}
          viewer={profile}
          justPublished={sp.published === "1"}
          askedId={sp.fuer ?? null}
          failedPhotos={Math.max(0, parseInt(sp.imgFailed ?? "", 10) || 0)}
        />
      ) : profile?.role === "photographer" ? (
        <PhotographerView shoot={shoot} viewer={profile} />
      ) : (
        <VisitorView shoot={shoot} signedIn={!!profile} />
      )}
      {profile?.is_admin ? <AdminPanel shoot={shoot} /> : null}
    </>
  );
}

/** Suspended, or somebody's booking: only the admin gets to it, to decide about it. */
async function HiddenShoot({ shoot }: { shoot: ShootDetail }) {
  const t = await getTranslations("shootDetail");
  return (
    <>
      <Brief
        shoot={shoot}
        second={shoot.is_suspended ? t("blocked.title") : shoot.location_city}
      />
      <AdminPanel shoot={shoot} />
    </>
  );
}

/**
 * Admins moderate a shoot from its own page, whichever view they get above,
 * and find it here again once it is suspended.
 */
async function AdminPanel({ shoot }: { shoot: ShootDetail }) {
  const t = await getTranslations("admin");
  return (
    <Section>
      <div className="max-w-[34em]" data-testid="shoot-admin-panel">
        <Heading className="pb-7">{t("adminPanel")}</Heading>
        <AdminShootActions
          id={shoot.id}
          title={shoot.title}
          isSuspended={shoot.is_suspended}
          deletable={!shoot.accepted_bid_id}
          afterDelete="/admin/shoots"
        />
      </div>
    </Section>
  );
}

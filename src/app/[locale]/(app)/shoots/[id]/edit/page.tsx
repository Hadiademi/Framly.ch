import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EditShootForm } from "@/components/edit-shoot-form";
import { loginHref } from "@/lib/login-next";
import { getShootCoverUrls } from "@/lib/shoot-cover";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function EditShootPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [profile, locale] = await Promise.all([getProfile(), getLocale()]);
  if (!profile) {
    redirect({ href: loginHref(`/shoots/${id}/edit`), locale });
    return null;
  }

  const supabase = await createClient();
  const { data: shoot } = await supabase
    .from("shoots")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  // Only the owner may edit, and only while the shoot is still open.
  if (!shoot || shoot.client_id !== profile.id || shoot.status !== "open") {
    redirect({ href: `/shoots/${id}`, locale });
    return null;
  }

  const covers = await getShootCoverUrls(supabase, [id], profile.id);

  const initial = {
    title: shoot.title,
    type: shoot.type,
    discipline: shoot.discipline,
    brief: shoot.brief,
    locationCity: shoot.location_city,
    locationPostcode: shoot.location_postcode ?? "",
    canton: shoot.canton,
    shootDate: shoot.shoot_date,
    startTime: shoot.start_time?.slice(0, 5) ?? "",
    durationHours: shoot.duration_hours,
    budgetUnclear: shoot.budget_min_chf === null,
    budgetMinChf: shoot.budget_min_chf ?? undefined,
    budgetMaxChf: shoot.budget_max_chf ?? undefined,
  };

  return <EditShootForm shootId={id} initial={initial} coverUrl={covers.get(id) ?? null} />;
}

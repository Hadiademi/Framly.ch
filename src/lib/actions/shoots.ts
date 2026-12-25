"use server";

import { dbError, isDbRefusal } from "@/lib/action-error";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getFreshUser, getProfile, getSessionUser } from "@/lib/auth";
import { createShootSchema } from "@/lib/validation/shoot";
import { notifyEmail, type EmailKind } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { isAllowedImage } from "@/lib/uploads";
import { getLocale, getTranslations } from "next-intl/server";
import { autoShootTitle, resolveShootTitle } from "@/lib/shoot-title";
import { sendNewShootNotice } from "@/lib/emails/new-shoot-notice";
import { captureError } from "@/lib/observability";
import { trackShootFormEvent } from "@/lib/actions/shoot-form-tracking";

type ErrResult = { ok: false; error: string };

/** Email the photographer of a bid after its status changed (best-effort). */
async function emailBidOutcome(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bidId: string,
  kind: EmailKind
): Promise<{ shootId: string } | null> {
  const { data: bid } = await supabase
    .from("bids")
    .select("photographer_id, shoot_id")
    .eq("id", bidId)
    .maybeSingle();
  if (!bid) return null;
  const { data: shoot } = await supabase
    .from("shoots")
    .select("title")
    .eq("id", bid.shoot_id)
    .maybeSingle();
  await notifyEmail({
    kind,
    recipientId: bid.photographer_id,
    shootId: bid.shoot_id,
    shootTitle: shoot?.title ?? null,
  });
  return { shootId: bid.shoot_id };
}

const MAX_SHOOT_IMAGES = 6;

/** Title as typed, or "<type> in <city>" in the poster's language. */
async function shootTitle(v: { title?: string; type: string; locationCity: string }) {
  if (v.title?.trim()) return resolveShootTitle(v.title, "");
  const locale = await getLocale();
  const t = await getTranslations({ locale });
  return resolveShootTitle(v.title, autoShootTitle(t, locale, v.type, v.locationCity));
}

function imageExt(file: File): string {
  const rawExt = file.name.includes(".")
    ? file.name.split(".").pop()!.toLowerCase()
    : "";
  const fromMime =
    file.type === "image/jpeg"
      ? "jpg"
      : file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : file.type === "image/gif"
            ? "gif"
            : "bin";
  return /^[a-z0-9]{1,5}$/.test(rawExt) ? rawExt : fromMime;
}

export async function createShootAction(
  raw: unknown,
  /** The visit to the order form, for the admin's funnel. */
  visitId?: string
): Promise<{ ok: true; id: string } | ErrResult> {
  const parsed = createShootSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const user = await getFreshUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const profile = await getProfile();
  if (!profile || profile.role !== "client")
    return { ok: false, error: "forbidden" };
  // Signed up through the order form's email code and has not set a password
  // yet (src/lib/actions/shoot-account.ts): the password step comes first.
  if (user.app_metadata?.needs_password === true)
    return { ok: false, error: "needs_password" };
  if (!(await rateLimit(`shoot:${user.id}`, 10, 3_600_000)))
    return { ok: false, error: "limit_reached" };

  const v = parsed.data;
  const supabase = await createClient();
  const title = await shootTitle(v);
  const { data, error } = await supabase
    .from("shoots")
    .insert({
      client_id: user.id,
      title,
      type: v.type,
      discipline: v.discipline,
      brief: v.brief,
      location_city: v.locationCity,
      location_postcode: v.locationPostcode || null,
      canton: v.canton,
      shoot_date: v.shootDate,
      start_time: v.startTime || null,
      duration_hours: v.durationHours,
      budget_min_chf: v.budgetUnclear ? null : (v.budgetMinChf ?? null),
      budget_max_chf: v.budgetUnclear ? null : (v.budgetMaxChf ?? null),
    })
    .select("id")
    .single();

  if (error || !data) return { ok: false, error: dbError(error, "shoots") };

  revalidatePath("/[locale]/(app)/my-shoots", "page");
  revalidatePath("/[locale]/(app)/home", "page");

  // Counted here, with the order itself: the form leaves for the order's page
  // right after, and a request of its own got lost on the way.
  if (visitId) {
    const locale = await getLocale();
    after(() => trackShootFormEvent({ visitId, event: "published", locale }));
  }

  // Internal heads-up to the team; best-effort, after the response.
  const budgetOpen = v.budgetUnclear;
  after(async () => {
    try {
      await sendNewShootNotice({
        shootId: data.id,
        title,
        type: v.type,
        discipline: v.discipline,
        city: v.locationCity,
        canton: v.canton,
        shootDate: v.shootDate,
        startTime: v.startTime || null,
        durationHours: v.durationHours,
        budgetMin: budgetOpen ? null : (v.budgetMinChf ?? null),
        budgetMax: budgetOpen ? null : (v.budgetMaxChf ?? null),
        clientName: profile.display_name,
        clientEmail: user.email ?? "",
      });
    } catch (err) {
      captureError(err, { scope: "email.new_shoot_notice" });
    }
  });

  return { ok: true, id: data.id };
}

// ---------------------------------------------------------------------------
// Reference images — optional inspiration photos attached to a shoot brief.
// ---------------------------------------------------------------------------
export async function updateShootAction(
  shootId: string,
  raw: unknown
): Promise<{ ok: true } | ErrResult> {
  const parsed = createShootSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const v = parsed.data;
  const supabase = await createClient();
  // Owner-scoped, open-only edit. RLS enforces ownership too; the status guard
  // keeps it open→open. A 0-row result means not-owner or no longer open.
  const { data, error } = await supabase
    .from("shoots")
    .update({
      title: await shootTitle(v),
      type: v.type,
      discipline: v.discipline,
      brief: v.brief,
      location_city: v.locationCity,
      location_postcode: v.locationPostcode || null,
      canton: v.canton,
      shoot_date: v.shootDate,
      start_time: v.startTime || null,
      duration_hours: v.durationHours,
      budget_min_chf: v.budgetUnclear ? null : (v.budgetMinChf ?? null),
      budget_max_chf: v.budgetUnclear ? null : (v.budgetMaxChf ?? null),
    })
    .eq("id", shootId)
    .eq("client_id", user.id)
    .eq("status", "open")
    .select("id");
  if (error) return { ok: false, error: dbError(error, "shoots") };
  if (!data || data.length === 0) return { ok: false, error: "forbidden" };

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");
  revalidatePath("/[locale]/(app)/my-shoots", "page");
  return { ok: true };
}

export async function addShootImage(
  shootId: string,
  formData: FormData
): Promise<{ ok: true; id: string; url: string } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const file = formData.get("file");
  if (
    !(file instanceof File) ||
    !isAllowedImage(file)
  ) {
    return { ok: false, error: "invalid_file" };
  }

  const supabase = await createClient();

  // Ownership guard (RLS also enforces this; fail fast with a clear error).
  const { data: shoot } = await supabase
    .from("shoots")
    .select("id")
    .eq("id", shootId)
    .eq("client_id", user.id)
    .maybeSingle();
  if (!shoot) return { ok: false, error: "forbidden" };

  const { count } = await supabase
    .from("shoot_images")
    .select("id", { count: "exact", head: true })
    .eq("shoot_id", shootId);
  if ((count ?? 0) >= MAX_SHOOT_IMAGES)
    return { ok: false, error: "photos_full" };

  const path = `${user.id}/${shootId}/${crypto.randomUUID()}.${imageExt(file)}`;

  const { error: uploadError } = await supabase.storage
    .from("shoot-refs")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) return { ok: false, error: dbError(uploadError, "shoots") };

  const { data: inserted, error: insertError } = await supabase
    .from("shoot_images")
    .insert({ shoot_id: shootId, storage_path: path })
    .select("id")
    .single();

  if (insertError || !inserted) {
    await supabase.storage.from("shoot-refs").remove([path]);
    return { ok: false, error: dbError(insertError, "shoots") };
  }

  // Private bucket: return a short-lived signed URL for the immediate preview.
  const { data: signed } = await supabase.storage
    .from("shoot-refs")
    .createSignedUrl(path, 3600);

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");

  return { ok: true, id: inserted.id, url: signed?.signedUrl ?? "" };
}

export async function removeShootImage(
  imageId: string
): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();

  const { data: row } = await supabase
    .from("shoot_images")
    .select("id, storage_path, shoot_id")
    .eq("id", imageId)
    .maybeSingle();
  if (!row) return { ok: false, error: "not_found" };

  // Confirm the caller owns the parent shoot.
  const { data: shoot } = await supabase
    .from("shoots")
    .select("id")
    .eq("id", row.shoot_id)
    .eq("client_id", user.id)
    .maybeSingle();
  if (!shoot) return { ok: false, error: "not_found" };

  await supabase.storage.from("shoot-refs").remove([row.storage_path]);

  const { error: deleteError } = await supabase
    .from("shoot_images")
    .delete()
    .eq("id", imageId);
  if (deleteError) return { ok: false, error: dbError(deleteError, "shoots") };

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");
  return { ok: true };
}

export async function acceptBidAction(
  bidId: string
): Promise<{ ok: true; conversationId: string | null } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_bid", { p_bid_id: bidId });
  if (error) {
    // accept_bid raises distinct, user-actionable refusals; collapsing
    // them all to "generic" left the client staring at "something went wrong"
    // with no idea whether to retry, pick someone else, or call support. The
    // raise messages are stable API of the function — map them to codes the
    // UI can name. Anything unrecognized still collapses via dbError.
    const msg = (error as { message?: string }).message ?? "";
    const mapped = (
      {
        "bid not acceptable": "bid_not_acceptable",
        "photographer suspended": "photographer_suspended",
        "discipline mismatch": "discipline_mismatch",
        "photographer unavailable": "photographer_unavailable",
        "photographer already booked": "photographer_already_booked",
        "shoot date passed": "shoot_closed",
      } as const
    )[msg];
    if (mapped) return { ok: false, error: mapped };
    return { ok: false, error: dbError(error, "shoots") };
  }

  const outcome = await emailBidOutcome(supabase, bidId, "bid_accepted");

  // The assign trigger opened the conversation; hand its id back so the
  // booking moment can offer "Message <photographer>" right away.
  const { data: conversation } = outcome
    ? await supabase
        .from("conversations")
        .select("id")
        .eq("shoot_id", outcome.shootId)
        .maybeSingle()
    : { data: null };

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");
  revalidatePath("/[locale]/(app)/my-shoots", "page");
  return { ok: true, conversationId: conversation?.id ?? null };
}

export async function declineBidAction(
  bidId: string
): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_bid", { p_bid_id: bidId });
  if (error) return { ok: false, error: dbError(error, "shoots") };

  await emailBidOutcome(supabase, bidId, "bid_declined");

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");
  revalidatePath("/[locale]/(app)/my-shoots", "page");
  return { ok: true };
}

export async function completeShootAction(
  shootId: string
): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_shoot", {
    p_shoot_id: shootId,
  });
  if (error) return { ok: false, error: dbError(error, "shoots") };

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");
  revalidatePath("/[locale]/(app)/my-shoots", "page");
  return { ok: true };
}

export async function cancelShootAction(
  shootId: string,
  reason?: string
): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  // Scope the update to the owner AND surface a clear "forbidden" when nothing
  // matched (a non-owner's update silently affects 0 rows otherwise — RLS still
  // blocks it, but the caller must not see a misleading success).
  const { data, error } = await supabase
    .from("shoots")
    .update({
      status: "cancelled",
      cancellation_reason: reason?.trim() ? reason.trim().slice(0, 500) : null,
    })
    .eq("id", shootId)
    .eq("client_id", user.id)
    .select("id, title, accepted_bid_id");
  // A booking can't be called off on/after the shoot day or while a dispute
  // is open (20261013130000); say so instead of failing generically.
  for (const refusal of ["booking_past", "dispute_open"] as const) {
    if (isDbRefusal(error, refusal)) return { ok: false, error: refusal };
  }
  if (error) return { ok: false, error: dbError(error, "shoots") };
  if (!data || data.length === 0) return { ok: false, error: "forbidden" };

  // If a photographer was assigned, email them the cancellation (in-app
  // notification is already created by the shoot_cancelled DB trigger).
  const cancelled = data[0];
  if (cancelled.accepted_bid_id) {
    const { data: bid } = await supabase
      .from("bids")
      .select("photographer_id")
      .eq("id", cancelled.accepted_bid_id)
      .maybeSingle();
    if (bid) {
      await notifyEmail({
        kind: "shoot_cancelled",
        recipientId: bid.photographer_id,
        shootId,
        shootTitle: cancelled.title,
      });
    }
  }

  revalidatePath("/[locale]/(app)/shoots/[id]", "page");
  revalidatePath("/[locale]/(app)/my-shoots", "page");
  return { ok: true };
}

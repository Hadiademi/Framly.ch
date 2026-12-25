"use server";

import { dbError } from "@/lib/action-error";
import { revalidatePath, revalidateTag } from "next/cache";
import { expirePhotographerImages, refreshPhotographerPhotos } from "@/lib/photographer-cache";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser, getProfile } from "@/lib/auth";
import {
  photographerDetailsSchema,
  reorderPortfolioSchema,
  portfolioCaptionSchema,
  type PhotographerDetailsInput,
} from "@/lib/validation/photographer";
import { isAllowedImage, PUBLIC_PHOTO_MAX_AGE } from "@/lib/uploads";
import { legacyLinkColumns } from "@/lib/links";

type OkResult<T extends object = object> = { ok: true } & T;
type ErrResult = { ok: false; error: string };
type ActionResult<T extends object = object> = OkResult<T> | ErrResult;

// ---------------------------------------------------------------------------
// 1. savePhotographerDetails
// ---------------------------------------------------------------------------
export async function savePhotographerDetails(
  raw: unknown
): Promise<{ ok: true } | ErrResult> {
  const parsed = photographerDetailsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const profile = await getProfile();
  if (!profile || profile.role !== "photographer")
    return { ok: false, error: "forbidden" };

  const {
    specialties,
    disciplines,
    coverageCantons,
    hourlyRateChf,
    links,
  }: PhotographerDetailsInput = parsed.data;

  const supabase = await createClient();

  const { error } = await supabase.from("photographer_details").upsert(
    {
      profile_id: user.id,
      specialties,
      disciplines,
      coverage_cantons: coverageCantons,
      hourly_rate_chf: hourlyRateChf ?? null,
      links,
      // Mirror the first website + first Instagram into the legacy columns so
      // a rollback to the previous release still shows them (see
      // 20261111130000_photographer_links.sql).
      ...legacyLinkColumns(links),
    },
    { onConflict: "profile_id" }
  );

  if (error) return { ok: false, error: dbError(error, "photographer") };

  revalidatePath("/[locale]/(app)/onboarding", "page");
  revalidatePath("/[locale]/(app)/home", "page");
  revalidateTag(`photographer:${user.id}`, "max");

  return { ok: true };
}

/**
 * Photographer asks an admin to verify their identity. Flips own status to
 * 'pending' (DB function is a no-op unless currently unverified/rejected, and
 * can only touch the caller's own row). Verified status is a trust badge, not a
 * gate on bidding.
 */
export async function requestVerification(
  note?: string
): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const profile = await getProfile();
  if (!profile || profile.role !== "photographer")
    return { ok: false, error: "forbidden" };

  const supabase = await createClient();

  // Store the evidence note (links to ID / business registration / proof) the
  // admin will review. Own-row, column-scoped grant; status stays out of reach.
  const trimmed = note?.trim().slice(0, 1000) ?? "";
  await supabase
    .from("photographer_details")
    .update({ verification_note: trimmed || null })
    .eq("profile_id", user.id);

  const { error } = await supabase.rpc("request_verification");
  if (error) return { ok: false, error: dbError(error, "photographer") };

  revalidatePath("/[locale]/(app)/profile", "page");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 2. addPortfolioImage
// ---------------------------------------------------------------------------
export async function addPortfolioImage(
  formData: FormData
): Promise<ActionResult<{ id: string; path: string; url: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const profile = await getProfile();
  if (!profile || profile.role !== "photographer")
    return { ok: false, error: "forbidden" };

  const file = formData.get("file");

  if (
    !(file instanceof File) ||
    !isAllowedImage(file)
  ) {
    return { ok: false, error: "invalid_file" };
  }

  const supabase = await createClient();

  // UX guard: cap at 20 images
  const { data: last, count } = await supabase
    .from("portfolio_images")
    .select("sort_order", { count: "exact" })
    .eq("photographer_id", user.id)
    .order("sort_order", { ascending: false })
    .limit(1);

  if ((count ?? 0) >= 20) return { ok: false, error: "photos_full" };

  // Derive extension. The filename is attacker-controlled, so only accept a
  // short alphanumeric ext; otherwise fall back to the MIME-derived one. This
  // keeps the storage key strictly `<uid>/<uuid>.<safe-ext>` (no traversal).
  const rawExt = file.name.includes(".")
    ? file.name.split(".").pop()!.toLowerCase()
    : "";
  const extFromMime =
    file.type === "image/jpeg"
      ? "jpg"
      : file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : file.type === "image/gif"
            ? "gif"
            : "bin";
  const ext = /^[a-z0-9]{1,5}$/.test(rawExt) ? rawExt : extFromMime;

  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("portfolio")
    .upload(path, file, {
      contentType: file.type,
      cacheControl: PUBLIC_PHOTO_MAX_AGE,
      upsert: false,
    });

  if (uploadError) return { ok: false, error: dbError(uploadError, "photographer") };

  const { data: inserted, error: insertError } = await supabase
    .from("portfolio_images")
    .insert({ photographer_id: user.id, storage_path: path })
    .select("id")
    .single();

  if (insertError || !inserted) {
    // Attempt to clean up the orphaned storage object
    await supabase.storage.from("portfolio").remove([path]);
    return { ok: false, error: dbError(insertError, "photographer") };
  }

  // At the end, where the editor shows it: once they were reordered, a new one
  // would otherwise come second. (The place cannot be given on insert.)
  const before = last?.[0]?.sort_order;
  if (before) {
    await supabase
      .from("portfolio_images")
      .update({ sort_order: before + 1 })
      .eq("id", inserted.id)
      .eq("photographer_id", user.id);
  }

  const { data: urlData } = supabase.storage
    .from("portfolio")
    .getPublicUrl(path);

  refreshPhotographerPhotos(user.id);

  return { ok: true, id: inserted.id, path, url: urlData.publicUrl };
}

// ---------------------------------------------------------------------------
// 2b. setCoverImage / removeCover — the public profile's cover band
// ---------------------------------------------------------------------------
function safeImageExt(file: File): string {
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

export async function setCoverImage(
  formData: FormData
): Promise<ActionResult<{ url: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const profile = await getProfile();
  if (!profile || profile.role !== "photographer")
    return { ok: false, error: "forbidden" };

  const file = formData.get("file");
  if (
    !(file instanceof File) ||
    !isAllowedImage(file)
  ) {
    return { ok: false, error: "invalid_file" };
  }

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("photographer_details")
    .select("cover_path")
    .eq("profile_id", user.id)
    .maybeSingle();

  const path = `${user.id}/cover/${crypto.randomUUID()}.${safeImageExt(file)}`;
  const { error: uploadError } = await supabase.storage
    .from("portfolio")
    .upload(path, file, {
      contentType: file.type,
      cacheControl: PUBLIC_PHOTO_MAX_AGE,
      upsert: false,
    });
  if (uploadError) return { ok: false, error: dbError(uploadError, "photographer") };

  const { error: updErr } = await supabase
    .from("photographer_details")
    .update({ cover_path: path })
    .eq("profile_id", user.id);
  if (updErr) {
    await supabase.storage.from("portfolio").remove([path]);
    return { ok: false, error: dbError(updErr, "photographer") };
  }

  // Best-effort cleanup of the previous cover object.
  if (current?.cover_path) {
    await supabase.storage.from("portfolio").remove([current.cover_path]);
  }

  const { data: urlData } = supabase.storage.from("portfolio").getPublicUrl(path);
  expirePhotographerImages(user.id);
  revalidatePath("/[locale]/(app)/profile", "page");
  return { ok: true, url: urlData.publicUrl };
}

export async function removeCover(): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("photographer_details")
    .select("cover_path")
    .eq("profile_id", user.id)
    .maybeSingle();

  const { error } = await supabase
    .from("photographer_details")
    .update({ cover_path: null })
    .eq("profile_id", user.id);
  if (error) return { ok: false, error: dbError(error, "photographer") };

  if (current?.cover_path) {
    await supabase.storage.from("portfolio").remove([current.cover_path]);
  }
  expirePhotographerImages(user.id);
  revalidatePath("/[locale]/(app)/profile", "page");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 2c. reorderPortfolioImages / setPortfolioCaption — portfolio editor pro
// ---------------------------------------------------------------------------

/**
 * Persist a new portfolio order. `orderedIds` is the caller's full set of image
 * ids in the desired order; each row's sort_order becomes its index. RLS gates
 * the writes, and we additionally verify every id belongs to the caller.
 */
export async function reorderPortfolioImages(
  orderedIds: string[]
): Promise<{ ok: true } | ErrResult> {
  const parsed = reorderPortfolioSchema.safeParse(orderedIds);
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();

  // The provided ids must be exactly the caller's own portfolio set — otherwise
  // a partial reorder could collide sort_order values or touch foreign rows.
  const { data: owned, error: fetchError } = await supabase
    .from("portfolio_images")
    .select("id")
    .eq("photographer_id", user.id);
  if (fetchError) return { ok: false, error: dbError(fetchError, "photographer") };

  const ownedIds = new Set((owned ?? []).map((r) => r.id));
  const ids = parsed.data;
  if (ids.length !== ownedIds.size || !ids.every((id) => ownedIds.has(id))) {
    return { ok: false, error: "invalid_input" };
  }

  const results = await Promise.all(
    ids.map((id, index) =>
      supabase
        .from("portfolio_images")
        .update({ sort_order: index })
        .eq("id", id)
        .eq("photographer_id", user.id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error)
    return { ok: false, error: dbError(failed.error, "photographer") };

  refreshPhotographerPhotos(user.id);
  revalidatePath("/[locale]/(app)/profile", "page");
  return { ok: true };
}

/**
 * Set or clear an image caption. An empty/whitespace caption clears it (→ null).
 * Own-row only; RLS + the explicit photographer_id filter keep it scoped.
 */
export async function setPortfolioCaption(
  imageId: string,
  caption: string | null
): Promise<{ ok: true } | ErrResult> {
  const parsed = portfolioCaptionSchema.safeParse({ imageId, caption });
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("portfolio_images")
    .update({ caption: parsed.data.caption })
    .eq("id", parsed.data.imageId)
    .eq("photographer_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: dbError(error, "photographer") };
  if (!updated) return { ok: false, error: "not_found" };

  revalidateTag(`photographer:${user.id}`, "max");
  revalidatePath("/[locale]/(app)/profile", "page");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 3. removePortfolioImage
// ---------------------------------------------------------------------------
export async function removePortfolioImage(
  imageId: string
): Promise<{ ok: true } | ErrResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();

  const { data: row, error: fetchError } = await supabase
    .from("portfolio_images")
    .select("id, storage_path")
    .eq("id", imageId)
    .eq("photographer_id", user.id) // defensive: only own images
    .maybeSingle();

  if (fetchError) return { ok: false, error: dbError(fetchError, "photographer") };
  if (!row) return { ok: false, error: "not_found" };

  const { error: storageError } = await supabase.storage
    .from("portfolio")
    .remove([row.storage_path]);

  if (storageError) return { ok: false, error: dbError(storageError, "photographer") };

  const { error: deleteError } = await supabase
    .from("portfolio_images")
    .delete()
    .eq("id", imageId)
    .eq("photographer_id", user.id);

  if (deleteError) return { ok: false, error: dbError(deleteError, "photographer") };

  expirePhotographerImages(user.id);

  return { ok: true };
}

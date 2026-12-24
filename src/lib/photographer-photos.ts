import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import { getStoredPhoto, type StoredPhoto } from "@/lib/portfolio-photo";

/**
 * The first photos of each photographer's portfolio, in the order they chose,
 * with their real size. Someone without a portfolio is represented by the
 * cover, if there is one, and otherwise has no entry.
 */
export async function getLeadPhotos(
  photographerIds: readonly string[],
  perPerson = 1
): Promise<Map<string, StoredPhoto[]>> {
  const ids = [...new Set(photographerIds)];
  if (ids.length === 0) return new Map();
  const supabase = createPublicClient();
  const [{ data: images }, { data: covers }] = await Promise.all([
    supabase
      .from("portfolio_images")
      .select("photographer_id, storage_path")
      .in("photographer_id", ids)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("photographer_details").select("profile_id, cover_path").in("profile_id", ids),
  ]);

  const paths = new Map<string, string[]>();
  for (const { photographer_id, storage_path } of images ?? []) {
    const own = paths.get(photographer_id) ?? [];
    if (own.length < perPerson) paths.set(photographer_id, [...own, storage_path]);
  }
  for (const { profile_id, cover_path } of covers ?? []) {
    if (cover_path && !paths.has(profile_id)) paths.set(profile_id, [cover_path]);
  }
  return new Map(
    await Promise.all(
      [...paths].map(async ([id, own]) => [id, await Promise.all(own.map(getStoredPhoto))] as const)
    )
  );
}

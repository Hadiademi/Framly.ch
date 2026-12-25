import "server-only";
import { unstable_cache } from "next/cache";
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
  const ids = [...new Set(photographerIds)].sort();
  if (ids.length === 0) return new Map();
  return new Map(await readLeadPhotos(ids, perPerson).catch(() => []));
}

/** As fresh as the directory these people come from, and renewed along with it. */
const readLeadPhotos = unstable_cache(queryLeadPhotos, ["lead-photos"], {
  revalidate: 120,
  tags: ["photographers-directory"],
});

async function queryLeadPhotos(
  ids: string[],
  perPerson: number
): Promise<[string, StoredPhoto[]][]> {
  const supabase = createPublicClient();
  const [{ data: images, error }, { data: covers, error: coversError }] = await Promise.all([
    supabase
      .from("portfolio_images")
      .select("photographer_id, storage_path")
      .in("photographer_id", ids)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("photographer_details").select("profile_id, cover_path").in("profile_id", ids),
  ]);
  // Thrown, so that a failure is not remembered.
  if (error ?? coversError) throw error ?? coversError;

  const paths = new Map<string, string[]>();
  for (const { photographer_id, storage_path } of images ?? []) {
    const own = paths.get(photographer_id) ?? [];
    if (own.length < perPerson) paths.set(photographer_id, [...own, storage_path]);
  }
  for (const { profile_id, cover_path } of covers ?? []) {
    if (cover_path && !paths.has(profile_id)) paths.set(profile_id, [cover_path]);
  }
  return Promise.all(
    [...paths].map(async ([id, own]): Promise<[string, StoredPhoto[]]> => [
      id,
      await Promise.all(own.map(getStoredPhoto)),
    ])
  );
}

import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FALLBACK_SIZE, fetchPhotoSize, type StoredPhoto } from "@/lib/portfolio-photo";
import { getSessionUser } from "@/lib/auth";
import { signForViewer } from "@/lib/signed-photos";
import { SIGNED_WINDOW_S, signedWindow } from "@/lib/signed-window";
import { createPublicClient } from "@/lib/supabase/public";

/** A photo the client added to a shoot, with its real size. */
export type ShootRef = StoredPhoto & { id: string };

async function sign(supabase: SupabaseClient, paths: string[]): Promise<[string, string][]> {
  const { data, error } = await supabase.storage.from("shoot-refs").createSignedUrls(paths, 3600);
  // Thrown, so that a failure is not remembered.
  if (error) throw error;
  return (data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : []));
}

/**
 * Photos of OPEN shoots may be seen by everyone; signing them once per 45
 * minutes keeps their address the same, so browser and image optimizer can
 * reuse what they have (see shoot-cover-cached.ts).
 */
const signPublic = (paths: string[]) =>
  unstable_cache(
    () => sign(createPublicClient(), paths),
    // The window is part of the key: an entry past its time would still be
    // handed out once more, with addresses that no longer work.
    ["shoot-refs-public", signedWindow(), ...paths],
    { revalidate: SIGNED_WINDOW_S }
  )();

/**
 * The reference photos of a shoot, in the client's order. They sit in a
 * private bucket whose rules mirror who may see the shoot: whoever may not,
 * gets no address and an empty list.
 */
export async function getShootRefs(
  supabase: SupabaseClient,
  shootId: string,
  open: boolean
): Promise<ShootRef[]> {
  const { data } = await supabase
    .from("shoot_images")
    .select("id, storage_path")
    .eq("shoot_id", shootId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  const rows = (data ?? []) as { id: string; storage_path: string }[];
  if (rows.length === 0) return [];

  const paths = rows.map((r) => r.storage_path);
  const urls = new Map(open ? await signPublic(paths).catch(() => []) : []);
  const missing = paths.filter((p) => !urls.has(p));
  const viewer = missing.length > 0 ? await getSessionUser() : null;
  if (viewer) {
    const own = await signForViewer(supabase, "shoot-refs", viewer.id, missing);
    for (const [path, url] of own) urls.set(path, url);
  }

  const refs = await Promise.all(
    rows.map(async ({ id, storage_path }) => {
      const src = urls.get(storage_path);
      if (!src) return null;
      // Kept by path: the address changes, what is stored there never does.
      const size = await unstable_cache(() => fetchPhotoSize(src), ["shoot-ref-size", storage_path], {
        revalidate: false,
      })().catch(() => FALLBACK_SIZE);
      return { id, src, ...size };
    })
  );
  return refs.filter((r) => r !== null);
}

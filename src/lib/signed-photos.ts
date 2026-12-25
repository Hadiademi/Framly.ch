import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { captureError } from "@/lib/observability";
import { SIGNED_WINDOW_S, signedWindow } from "@/lib/signed-window";

/** How long a signed address works; always longer than it is handed out. */
const VALID_S = 3600;

/**
 * Addresses of private photos for one person, the same ones for 45 minutes.
 * Signed anew on every page, a photo had another address each time, and the
 * browser and the optimizer had to fetch it again on every visit.
 *
 * Only for paths this person has just been allowed to read: the caller asks
 * the database for them every time, only the signing is remembered, and only
 * for `viewerId`.
 */
export async function signForViewer(
  supabase: SupabaseClient,
  bucket: string,
  viewerId: string,
  paths: string[]
): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const sign = unstable_cache(
    async (): Promise<[string, string][]> => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, VALID_S);
      // Thrown, so that a failure is not remembered.
      if (error) throw error;
      return (data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : []));
    },
    ["signed-photos", bucket, viewerId, signedWindow(), ...paths],
    { revalidate: SIGNED_WINDOW_S }
  );
  // The page works without its photos, but not quietly.
  const signed = await sign().catch((error) => {
    captureError(error, { scope: "signForViewer", bucket });
    return [];
  });
  return new Map(signed);
}

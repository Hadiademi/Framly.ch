import "server-only";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { captureError } from "@/lib/observability";

const countPublicOpenShoots = unstable_cache(
  async (): Promise<number> => {
    // Same filter as the browse page: past-dated open shoots are not listed.
    const today = new Date().toISOString().slice(0, 10);
    const { count, error } = await createPublicClient()
      .from("shoots")
      .select("id", { count: "exact", head: true })
      .eq("status", "open")
      .gte("shoot_date", today);
    // Throw so a failed read is never cached as "no shoots".
    if (error) throw error;
    return count ?? 0;
  },
  ["public-open-shoots-count"],
  { revalidate: 300, tags: ["shoots:open"] }
);

/**
 * Whether the public browse page has anything to show. A failed read answers
 * yes: a short database problem must not take the page out of search results.
 */
export async function hasPublicOpenShoots(): Promise<boolean> {
  try {
    return (await countPublicOpenShoots()) > 0;
  } catch (err) {
    captureError(err, { scope: "seo.openShoots" });
    return true;
  }
}

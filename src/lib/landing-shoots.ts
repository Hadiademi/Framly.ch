import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { zurichDateString } from "@/lib/billing/zurich";
import { locate } from "@/lib/landing-photographers";

/** Dots on the map stay readable up to about this many. */
const MAX_SHOOTS = 60;

/**
 * Open shoots for the landing page's map, newest first. Cached at the data
 * layer, so the database is asked at most once a minute whatever the traffic;
 * hiding or deleting a shoot drops the entry at once (tag `shoots:open`).
 */
export const getLandingShoots = unstable_cache(
  async () => {
    const { data } = await createPublicClient()
      .from("shoots")
      .select(
        "id,title,type,location_city,canton,shoot_date,duration_hours,budget_min_chf,budget_max_chf,created_at"
      )
      .eq("status", "open")
      // Past ones take no more offers (RLS), so they are not open to anyone.
      .gte("shoot_date", zurichDateString(new Date()))
      .order("created_at", { ascending: false })
      .limit(MAX_SHOOTS);
    return (data ?? []).map((s) => ({ ...s, ...locate(s.location_city, s.canton) }));
  },
  ["landing-open-shoots"],
  { revalidate: 60, tags: ["shoots:open"] }
);

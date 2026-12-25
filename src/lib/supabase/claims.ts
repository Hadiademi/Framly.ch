import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who the session cookie says is asking, once its signature is checked. Null
 * without a session, and also for a cookie that holds no token at all:
 * getClaims() throws on that one, and every page would fail until the cookie
 * is deleted.
 */
export async function readClaims(supabase: Pick<SupabaseClient, "auth">) {
  try {
    const { data } = await supabase.auth.getClaims();
    return data?.claims ?? null;
  } catch {
    return null;
  }
}

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Address of a portrait. `avatar_url` holds a path in the public bucket, or a
 * whole address for people who came in with Google.
 */
export function avatarSrc(supabase: SupabaseClient, stored: string | null): string | null {
  if (!stored) return null;
  if (/^https?:\/\//.test(stored)) return stored;
  return supabase.storage.from("avatars").getPublicUrl(stored).data.publicUrl;
}

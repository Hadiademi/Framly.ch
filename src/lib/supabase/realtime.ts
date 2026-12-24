import { createClient as createRealtimeClient } from "@supabase/supabase-js";
import { createClient as createBrowserClient } from "./client";
import type { Database } from "./database.types";

// ── ONE websocket per tab ──────────────────────────────────────────────
// Every `@supabase/supabase-js` client opens its own realtime websocket, and
// Supabase's concurrency ceiling is counted in websocket connections. Several
// components need live data (inbox liveness, the notification bell, the open
// thread), so instead of each calling createClient() (= a fresh socket) they
// all share THIS singleton and open their own multiplexed CHANNEL on it. Result:
// one socket per tab regardless of how many components are mounted — a ~2–3×
// lift on the exact scaling ceiling. The socket lives for the tab's lifetime;
// there is intentionally no disconnect() here (that would kill sibling channels).

type RealtimeClient = ReturnType<typeof createRealtimeClient<Database>>;

let shared: RealtimeClient | undefined;

/**
 * Lazily create (once, in the browser) the shared realtime client. Components
 * call this and open their own channel; the CLIENT (websocket) is shared, the
 * channels are not.
 *
 * Realtime RLS needs the user's access token. The library asks `accessToken`
 * for it on connect and again with every heartbeat, and what it answers wins
 * over an earlier setAuth(). Without this callback it fell back to the
 * anonymous key after 25 seconds, and nothing arrived live any more.
 */
export function getRealtimeClient(): RealtimeClient {
  if (shared) return shared;

  shared = createRealtimeClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      accessToken: async () => {
        const { data } = await createBrowserClient().auth.getSession();
        return data.session?.access_token ?? null;
      },
    }
  );

  // The browser client renews the token about once an hour: pass it on at
  // once instead of with the next heartbeat.
  if (typeof window !== "undefined") {
    createBrowserClient().auth.onAuthStateChange((_event, session) => {
      if (session) void shared!.realtime.setAuth(session.access_token);
    });
  }

  return shared;
}

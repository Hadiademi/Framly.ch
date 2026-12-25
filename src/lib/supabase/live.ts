import type { RealtimeChannel } from "@supabase/supabase-js";

/**
 * Opens a channel on the tab's one socket and listens to it; returns how to
 * stop. The database library (67 KB) is loaded here and not with the page:
 * what it brings is news, and news can wait until the page is there. Visitors
 * never load it at all.
 *
 * `onLost` runs when the connection was lost (a phone in the pocket) and may
 * have missed something; the token has been renewed by then.
 */
export function listen(
  name: string,
  add: (channel: RealtimeChannel) => RealtimeChannel,
  onLost?: () => void
): () => void {
  let stopped = false;
  let close = () => {};

  async function open() {
    const [{ createClient }, { getRealtimeClient }] = await Promise.all([
      import("./client"),
      import("./realtime"),
    ]);
    const auth = createClient().auth;
    const { data } = await auth.getSession();
    if (stopped || !data.session) return;
    // RLS decides what arrives, by the person's own token.
    const rt = getRealtimeClient();
    await rt.realtime.setAuth(data.session.access_token);
    if (stopped) return;

    const channel = add(rt.channel(name));
    // Only this channel: others share the socket.
    close = () => void rt.removeChannel(channel);
    channel.subscribe(async (status) => {
      if (!onLost || stopped || (status !== "CHANNEL_ERROR" && status !== "TIMED_OUT")) return;
      const { data: now } = await auth.getSession();
      if (now.session) await rt.realtime.setAuth(now.session.access_token);
      if (!stopped) onLost();
    });
  }

  // Without a connection the page works as it is, only not live.
  open().catch(() => {});
  return () => {
    stopped = true;
    close();
  };
}

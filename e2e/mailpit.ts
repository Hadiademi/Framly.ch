// Reads the local Supabase inbox: Mailpit, started by `supabase start`.
// Only for local e2e runs; production mail never goes through it.
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const WAIT_MS = 10_000;

type MessageSummary = { ID: string; Created: string };

async function search(email: string): Promise<MessageSummary[]> {
  const query = encodeURIComponent(`to:"${email}"`);
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
  if (!res.ok) throw new Error(`Mailpit search failed (${res.status})`);
  const body = (await res.json()) as { messages?: MessageSummary[] };
  // Newest first, whatever order the API returns.
  return (body.messages ?? []).sort((a, b) => b.Created.localeCompare(a.Created));
}

/** How many emails Mailpit holds for this address right now. */
export async function countMessages(email: string): Promise<number> {
  return (await search(email)).length;
}

/**
 * The 6-digit code in the newest email to `email`. Polls for up to 10 s.
 * With `count`, waits until at least that many emails have arrived, so a
 * resend returns the new code, not the previous one.
 */
export async function latestCode(
  email: string,
  { count = 1 }: { count?: number } = {}
): Promise<string> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const messages = await search(email);
    if (messages.length >= count) {
      const res = await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`);
      if (!res.ok) throw new Error(`Mailpit message failed (${res.status})`);
      const message = (await res.json()) as { Text?: string; HTML?: string };
      // Tags go first (with attributes like color:#141414), so only the
      // visible text is searched.
      const text = message.Text?.trim()
        ? message.Text
        : (message.HTML ?? "").replace(/<[^>]*>/g, " ");
      const code = text.match(/\b\d{6}\b/)?.[0];
      if (code) return code;
    }
    if (Date.now() > deadline) {
      throw new Error(`No code email (${count}) for ${email} within ${WAIT_MS / 1000} s`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

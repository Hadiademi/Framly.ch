import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// /auth/confirm verifies an email link (token_hash). An account created by
// the order form's email code carries a random password and
// app_metadata.needs_password until its owner chooses one. Someone who left
// the form at the code step and later registered on /register with the same
// address confirms through here; the password typed on /register never
// reached the account (GoTrue does not update an existing unconfirmed user),
// so they are sent to choose one now. The order form asks for it itself.
const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { GET } from "./route";

function verifies(user: Record<string, unknown> | null, error: unknown = null) {
  const verifyOtp = vi.fn().mockResolvedValue({ data: { user, session: user ? {} : null }, error });
  createClient.mockResolvedValue({ auth: { verifyOtp } });
  return verifyOtp;
}

const flagged = {
  id: "u1",
  app_metadata: { provider: "email", needs_password: true },
  user_metadata: { locale: "fr" },
};
const normal = { id: "u2", app_metadata: { provider: "email" }, user_metadata: {} };

const confirm = (query: string) =>
  GET(new NextRequest(`https://framly.ch/auth/confirm?token_hash=th&${query}`));
const location = (res: Response) => res.headers.get("location");

beforeEach(() => vi.clearAllMocks());

describe("/auth/confirm", () => {
  it("a normal sign-up goes where the link says, with the welcome toast", async () => {
    verifies(normal);
    const res = await confirm("type=signup&next=https://framly.ch/de/home");
    expect(location(res)).toBe("https://framly.ch/de/home?flash=emailConfirmed");
  });

  it("an account that still has the random password is sent to choose one", async () => {
    verifies(flagged);
    const res = await confirm("type=signup&locale=de&next=https://framly.ch");
    expect(location(res)).toBe("https://framly.ch/de/reset-password");
  });

  it("uses the account's language when the link has none", async () => {
    verifies(flagged);
    const res = await confirm("type=signup&next=https://framly.ch");
    expect(location(res)).toBe("https://framly.ch/fr/reset-password");
  });

  it("the order form asks for the password itself: a link back to it goes there", async () => {
    verifies(flagged);
    const res = await confirm("type=signup&next=https://framly.ch/en/shoots/new");
    expect(location(res)).toBe("https://framly.ch/en/shoots/new?flash=emailConfirmed");
  });

  it("a hostile next never leads off-site, flagged or not", async () => {
    verifies(flagged);
    const res = await confirm("type=signup&locale=de&next=https://evil.example/de/shoots/new");
    expect(location(res)).toBe("https://framly.ch/de/reset-password");

    verifies(normal);
    const res2 = await confirm("type=signup&locale=de&next=//evil.example");
    expect(location(res2)).toBe("https://framly.ch/de/home?flash=emailConfirmed");
  });

  it("a password-reset link of a flagged account lands on the same page", async () => {
    verifies(flagged);
    const res = await confirm("type=recovery&locale=de&next=https://framly.ch/de/reset-password");
    expect(location(res)).toBe("https://framly.ch/de/reset-password");
  });

  it("only a literal true counts as the flag", async () => {
    verifies({ ...normal, app_metadata: { needs_password: "true" } });
    const res = await confirm("type=signup&next=https://framly.ch/de/home");
    expect(location(res)).toBe("https://framly.ch/de/home?flash=emailConfirmed");
  });

  it("an expired or used link still goes to login with the banner", async () => {
    verifies(null, { status: 403, code: "otp_expired" });
    const res = await confirm("type=signup&locale=de");
    expect(location(res)).toBe("https://framly.ch/de/login?error=expired");
  });
});

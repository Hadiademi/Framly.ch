import { describe, expect, it, vi } from "vitest";

// The button's module imports the browser Supabase client; only the pure
// redirect logic is tested here.
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

import { continueWithGoogle } from "./google-button";

describe("continueWithGoogle", () => {
  it("waits for the draft to be saved before leaving for Google", async () => {
    const order: string[] = [];
    let saved!: () => void;
    const beforeRedirect = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          saved = () => {
            order.push("saved");
            resolve();
          };
        })
    );
    const signIn = vi.fn(async () => {
      order.push("redirect");
      return { error: null };
    });

    const going = continueWithGoogle({
      origin: "https://framly.ch",
      locale: "de",
      role: "client",
      next: "/de/shoots/new",
      beforeRedirect,
      signIn,
    });
    await Promise.resolve();
    expect(beforeRedirect).toHaveBeenCalledTimes(1);
    expect(signIn).not.toHaveBeenCalled();

    saved();
    expect(await going).toBe(true);
    expect(order).toEqual(["saved", "redirect"]);
  });

  it("sends role, locale and next to the callback", async () => {
    const signIn = vi.fn(async (redirectTo: string) => ({ error: redirectTo ? null : "no url" }));
    await continueWithGoogle({
      origin: "https://framly.ch",
      locale: "fr",
      role: "client",
      next: "/fr/shoots/new",
      signIn,
    });

    const url = new URL(signIn.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe("https://framly.ch/auth/callback");
    expect(url.searchParams.get("locale")).toBe("fr");
    expect(url.searchParams.get("role")).toBe("client");
    expect(url.searchParams.get("next")).toBe("/fr/shoots/new");
  });

  it("login and register keep their callback without next", async () => {
    const signIn = vi.fn(async (redirectTo: string) => ({ error: redirectTo ? null : "no url" }));
    await continueWithGoogle({ origin: "https://framly.ch", locale: "de", signIn });
    expect(signIn).toHaveBeenCalledWith("https://framly.ch/auth/callback?locale=de");
  });

  it("still signs in when saving fails, and reports a failed sign-in", async () => {
    const signIn = vi.fn(async () => ({ error: new Error("provider disabled") }));
    const result = await continueWithGoogle({
      origin: "https://framly.ch",
      locale: "de",
      beforeRedirect: () => Promise.reject(new Error("quota")),
      signIn,
    });
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(result).toBe(false);
  });

  // A stalled IndexedDB (a known WebKit bug) must not leave the button
  // spinning forever: after about 2 s the sign-in goes ahead without the save.
  it("leaves for Google after about 2 s even when saving never finishes", async () => {
    vi.useFakeTimers();
    try {
      const signIn = vi.fn(async () => ({ error: null }));
      const going = continueWithGoogle({
        origin: "https://framly.ch",
        locale: "de",
        beforeRedirect: () => new Promise<void>(() => {}),
        signIn,
      });
      await vi.advanceTimersByTimeAsync(1_900);
      expect(signIn).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(signIn).toHaveBeenCalledTimes(1);
      await expect(going).resolves.toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a sign-in that throws (offline) is a failed sign-in, not a stuck button", async () => {
    const result = await continueWithGoogle({
      origin: "https://framly.ch",
      locale: "de",
      signIn: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    expect(result).toBe(false);
  });
});

import { describe, expect, it, vi, beforeEach } from "vitest";

// notifyEmail resolves its admin client via createAdminClient() on every call
// (no injection seam), so we fake the module it imports from. The fake query
// builder is chainable (every method returns `this`) and thenable (awaiting
// it anywhere in the chain resolves to the configured result), which mirrors
// how supabase-js query builders behave.
const { createAdminClient } = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));

import { link, notifyEmail } from "@/lib/email";

type QueryResult = { data: unknown; error: null };

function makeQueryBuilder(result: QueryResult) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of ["select", "eq", "gte", "is", "limit", "maybeSingle"]) {
    builder[method] = vi.fn(chain);
  }
  builder.then = ((onFulfilled: (value: QueryResult) => unknown) =>
    Promise.resolve(result).then(onFulfilled)) as PromiseLike<QueryResult>["then"];
  return builder as unknown as PromiseLike<QueryResult>;
}

function fakeAdmin(opts: { existingRow: unknown }) {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const outboxSelectResult: QueryResult = {
    data: opts.existingRow,
    error: null,
  };
  const from = vi.fn((table: string) => {
    if (table === "email_outbox") {
      return {
        select: vi.fn(() => makeQueryBuilder(outboxSelectResult)),
        insert,
      };
    }
    // profiles: no pref column configured on message_received's gate is
    // "notify_messages", so return enabled (not explicitly false).
    return makeQueryBuilder({ data: { notify_messages: true }, error: null });
  });
  return { from, insert };
}

describe("notifyEmail dedupe", () => {
  beforeEach(() => {
    createAdminClient.mockReset();
  });

  it("skips the insert when a recent matching row already exists", async () => {
    const admin = fakeAdmin({ existingRow: { id: 1 } });
    createAdminClient.mockReturnValue(admin);

    await notifyEmail({
      kind: "message_received",
      recipientId: "user-1",
      shootId: "shoot-1",
      dedupeWindowMs: 900_000,
    });

    expect(admin.insert).not.toHaveBeenCalled();
  });

  it("inserts when no recent matching row exists", async () => {
    const admin = fakeAdmin({ existingRow: null });
    createAdminClient.mockReturnValue(admin);

    await notifyEmail({
      kind: "message_received",
      recipientId: "user-1",
      shootId: "shoot-1",
      dedupeWindowMs: 900_000,
    });

    expect(admin.insert).toHaveBeenCalledTimes(1);
    expect(admin.insert).toHaveBeenCalledWith(
      expect.objectContaining({ recipient_id: "user-1", kind: "message_received" })
    );
  });

  it("does not run the dedupe check when dedupeWindowMs is omitted", async () => {
    const admin = fakeAdmin({ existingRow: { id: 1 } });
    createAdminClient.mockReturnValue(admin);

    await notifyEmail({
      kind: "message_received",
      recipientId: "user-1",
      shootId: "shoot-1",
    });

    // No dedupeWindowMs => existing behaviour => always insert.
    expect(admin.insert).toHaveBeenCalledTimes(1);
  });
});

describe("render escapes user-controlled content", () => {
  // shoots.title (3-120 chars) and profiles.display_name (1-80) have no
  // character constraint, so both reach the email template as arbitrary text.
  // Unescaped, any client could make Framly's own DKIM-signed domain deliver an
  // attacker-authored link to every matched photographer.
  it("escapes markup in the shoot title so an email cannot carry an injected link", async () => {
    const { render } = await import("@/lib/email");
    const evil = '<a href="https://evil.example">Bestaetigen</a>';
    const { html, text } = render(
      "bid_received",
      "de",
      "Marko",
      evil,
      "https://framly.ch/x"
    );

    expect(html).not.toContain('<a href="https://evil.example"');
    expect(html).toContain("&lt;a href=&quot;https://evil.example&quot;&gt;");
    // The plain-text alternative is not HTML — escaping there would show the
    // entities literally to the reader, so it must stay raw.
    expect(text).toContain(evil);
  });

  it("escapes markup in the display name", async () => {
    const { render } = await import("@/lib/email");
    const { html } = render(
      "bid_accepted",
      "en",
      '<script>alert(1)</script>',
      null,
      "https://framly.ch/x"
    );

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("escapes the CTA url so it cannot break out of the href attribute", async () => {
    const { render } = await import("@/lib/email");
    const { html } = render(
      "bid_received",
      "de",
      "Marko",
      null,
      'https://framly.ch/x" onmouseover="alert(1)'
    );

    expect(html).not.toContain('" onmouseover="');
    expect(html).toContain("&quot; onmouseover=&quot;");
  });

  it("leaves ordinary titles readable — no double-escaping of plain text", async () => {
    const { render } = await import("@/lib/email");
    const { html } = render(
      "bid_received",
      "de",
      "Marko",
      "Hochzeit in Chur",
      "https://framly.ch/x"
    );

    expect(html).toContain("Hochzeit in Chur");
    expect(html).not.toContain("&amp;amp;");
  });
});

describe("render (branded template)", () => {
  it("renders every kind in every locale with the brand invariants intact", async () => {
    const { render, COPY } = await import("@/lib/email");
    const kinds = Object.keys(COPY) as (keyof typeof COPY)[];
    for (const kind of kinds) {
      for (const locale of ["de", "fr", "en"] as const) {
        const { subject, html, text } = render(
          kind,
          locale,
          "Marko",
          kind === "welcome" ? null : "Hochzeit in Chur",
          "https://framly.ch/x"
        );
        expect(subject).toBe(COPY[kind][locale].subject);
        // Wordmark with the terracotta period, as text (never an image).
        expect(html).toContain('Framly<span style="color:#C8462C">.</span>');
        expect(html).not.toContain("<img");
        // Preheader, CTA link, legal footer.
        expect(html).toContain("mso-hide:all");
        expect(html).toContain('href="https://framly.ch/x"');
        expect(html).toContain("/impressum");
        expect(html).toContain(COPY[kind][locale].cta);
        // Plain-text alternative carries the CTA URL too.
        expect(text).toContain("https://framly.ch/x");
      }
    }
  });
});

describe("renderCompGranted (the gift email)", () => {
  const until = new Date("2027-01-07T12:00:00Z");

  it("names the plan, the end date and what it unlocks, per language", async () => {
    const { renderCompGranted } = await import("@/lib/email");
    const de = renderCompGranted("de", "Marko", "premium", until, "https://framly.ch/de/shoots");
    expect(de.subject).toContain("Premium");
    expect(de.html).toContain("7. Januar 2027");
    expect(de.html).toContain("unbegrenzt");
    expect(de.html).toContain("Aufträge ansehen");
    expect(de.html).toContain('href="https://framly.ch/de/shoots"');
    expect(de.text).toContain("7. Januar 2027");

    const fr = renderCompGranted("fr", "Claire", "standard", until, "https://framly.ch/fr/shoots");
    expect(fr.subject).toContain("Standard");
    expect(fr.html).toContain("7 janvier 2027");
    expect(fr.html).toContain("32");

    const en = renderCompGranted("en", "Sam", "basic", until, "https://framly.ch/en/shoots");
    expect(en.html).toContain("7 January 2027");
    expect(en.html).toContain("5 offers");
  });

  it("says plainly what happens when the gift ends", async () => {
    const { renderCompGranted } = await import("@/lib/email");
    const { text } = renderCompGranted("de", "Marko", "premium", until, "https://framly.ch/x");
    expect(text).toContain("Free");
  });

  it("keeps the brand template and escapes the name", async () => {
    const { renderCompGranted } = await import("@/lib/email");
    const { html } = renderCompGranted("en", "<b>x</b>", "premium", until, "https://framly.ch/x");
    expect(html).toContain('Framly<span style="color:#C8462C">.</span>');
    expect(html).toContain("/impressum");
    expect(html).not.toContain("<b>x</b>");
  });
});


describe("where an e-mail's button leads", () => {
  const path = (...args: Parameters<typeof link>) => {
    const { pathname, search } = new URL(link(...args));
    return pathname + search;
  };

  it("goes through signing in when it is about one person's shoot", () => {
    for (const kind of [
      "bid_received",
      "bid_accepted",
      "shoot_cancelled",
      "zero_bid_rescue",
      "review_request",
    ] as const) {
      expect(path(kind, "fr", "42")).toBe("/fr/login?next=%2Fshoots%2F42");
    }
  });

  it("shows a shoot that is still open right away", () => {
    expect(path("shoot_invitation", "de", "42")).toBe("/de/shoots/42");
    expect(path("shoot_match", "en", "42")).toBe("/en/shoots/42");
  });
});

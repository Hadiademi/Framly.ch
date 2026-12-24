import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));
const { captureError } = vi.hoisted(() => ({ captureError: vi.fn() }));
vi.mock("@/lib/email", async () => {
  const actual = await vi.importActual<typeof import("@/lib/email")>("@/lib/email");
  return { escapeHtml: actual.escapeHtml, sendEmail };
});
vi.mock("@/lib/observability", () => ({ captureError }));

import { CONTACT_EMAIL } from "@/lib/contact";
import {
  renderNewShootNotice,
  sendNewShootNotice,
  type NewShootNotice,
} from "./new-shoot-notice";

const notice: NewShootNotice = {
  shootId: "abc-123",
  title: "Hochzeit in Zermatt",
  type: "wedding",
  discipline: "photo",
  city: "Zermatt",
  canton: "VS",
  shootDate: "2099-08-14",
  startTime: "17:30",
  durationHours: 10,
  budgetMin: 800,
  budgetMax: 1200,
  clientName: "Anna Muster",
  clientEmail: "anna@example.ch",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("renderNewShootNotice", () => {
  it("has the subject, details, client and link", () => {
    const r = renderNewShootNotice(notice, "https://framly.ch");
    expect(r.subject).toBe("Neuer Auftrag: Hochzeit in Zermatt");
    for (const out of [r.html, r.text]) {
      expect(out).toContain("Zermatt");
      expect(out).toContain("VS");
      expect(out).toContain("14.08.2099");
      expect(out).toContain("10");
      expect(out).toContain("Anna Muster");
      expect(out).toContain("anna@example.ch");
      expect(out).toContain("https://framly.ch/de/shoots/abc-123");
    }
  });

  it('says "offen" when the budget is open', () => {
    const r = renderNewShootNotice(
      { ...notice, budgetMin: null, budgetMax: null },
      "https://framly.ch"
    );
    expect(r.html).toContain("offen");
    expect(r.text).toContain("offen");
  });

  it("escapes user values in the html", () => {
    const r = renderNewShootNotice(
      { ...notice, title: "<script>alert(1)</script>", clientName: "<b>x</b>" },
      "https://framly.ch"
    );
    expect(r.html).not.toContain("<script>");
    expect(r.html).not.toContain("<b>x</b>");
    expect(r.html).toContain("&lt;script&gt;");
  });
});

describe("sendNewShootNotice", () => {
  it("sends to the contact address when Resend is configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    sendEmail.mockResolvedValue(undefined);
    await sendNewShootNotice(notice);
    expect(sendEmail).toHaveBeenCalledWith(
      CONTACT_EMAIL,
      "Neuer Auftrag: Hochzeit in Zermatt",
      expect.any(String),
      expect.any(String)
    );
  });

  it("is a no-op without a Resend key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await sendNewShootNotice(notice);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("reports a failure to captureError and does not throw", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const err = new Error("resend 500");
    sendEmail.mockRejectedValue(err);
    await expect(sendNewShootNotice(notice)).resolves.toBeUndefined();
    expect(captureError).toHaveBeenCalledWith(err, { scope: "email.new_shoot_notice" });
  });
});

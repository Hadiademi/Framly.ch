import { describe, expect, it } from "vitest";
import {
  initialPasswordSchema,
  sendShootCodeSchema,
  verifyShootCodeSchema,
} from "./shoot-account";

const send = {
  email: "anna@example.ch",
  displayName: "Anna Muster",
  acceptTerms: true,
  locale: "de",
};

describe("sendShootCodeSchema", () => {
  it("trims and lowercases the email and trims the name", () => {
    const r = sendShootCodeSchema.safeParse({
      ...send,
      email: "  Anna@Example.CH ",
      displayName: "  Anna  ",
    });
    expect(r.success && r.data.email).toBe("anna@example.ch");
    expect(r.success && r.data.displayName).toBe("Anna");
  });

  it.each([
    ["an invalid email", { email: "nope" }],
    ["a name shorter than 2 after trimming", { displayName: " a " }],
    ["a name longer than 80", { displayName: "x".repeat(81) }],
    ["terms not accepted", { acceptTerms: false }],
    ["an unknown locale", { locale: "it" }],
  ])("rejects %s", (_n, patch) => {
    expect(sendShootCodeSchema.safeParse({ ...send, ...patch }).success).toBe(false);
  });

  it("accepts the honeypot field", () => {
    const r = sendShootCodeSchema.safeParse({ ...send, website: "http://spam" });
    expect(r.success && r.data.website).toBe("http://spam");
  });
});

describe("verifyShootCodeSchema", () => {
  it("accepts a 6-digit code and normalises the email", () => {
    const r = verifyShootCodeSchema.safeParse({ email: " A@B.CH", code: "012345" });
    expect(r.success && r.data).toEqual({ email: "a@b.ch", code: "012345" });
  });

  it.each(["12345", "1234567", "12a456", ""])("rejects code %j", (code) => {
    expect(verifyShootCodeSchema.safeParse({ email: "a@b.ch", code }).success).toBe(false);
  });
});

describe("initialPasswordSchema", () => {
  it("uses the register rule (8–72)", () => {
    expect(initialPasswordSchema.safeParse({ password: "1234567" }).success).toBe(false);
    expect(initialPasswordSchema.safeParse({ password: "12345678" }).success).toBe(true);
    expect(initialPasswordSchema.safeParse({ password: "x".repeat(73) }).success).toBe(false);
  });
});

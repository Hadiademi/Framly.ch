import { z } from "zod";

// Order form without an account (src/lib/actions/shoot-account.ts).
// Emails are trimmed and lowercased so "  Anna@Example.CH " is the same
// account, rate-limit bucket and code everywhere.
const email = z.string().trim().toLowerCase().email();

export const sendShootCodeSchema = z.object({
  email,
  displayName: z.string().trim().min(2).max(80),
  acceptTerms: z.literal(true, "v:acceptTerms"),
  // Honeypot: hidden from people, filled by bots.
  website: z.string().optional(),
  locale: z.enum(["de", "fr", "en"]),
});

export const verifyShootCodeSchema = z.object({
  email,
  code: z.string().trim().regex(/^\d{6}$/),
});

// Same rule as the register form.
export const initialPasswordSchema = z.object({
  password: z.string().min(8).max(72),
});

export type SendShootCodeInput = z.infer<typeof sendShootCodeSchema>;
export type VerifyShootCodeInput = z.infer<typeof verifyShootCodeSchema>;
export type InitialPasswordInput = z.infer<typeof initialPasswordSchema>;

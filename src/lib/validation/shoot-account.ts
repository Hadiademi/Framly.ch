import { z } from "zod";

// Order form without an account (src/lib/actions/shoot-account.ts).
// Emails are trimmed and lowercased so "  Anna@Example.CH " is the same
// account, rate-limit bucket and code everywhere.
const email = z.string().trim().toLowerCase().email();

// The name on the account step (and again with the first password).
const displayName = z.string().trim().min(2).max(80);

export const sendShootCodeSchema = z.object({
  email,
  displayName,
  acceptTerms: z.literal(true, "v:acceptTerms"),
  // Honeypot: hidden from people, filled by bots.
  website: z.string().optional(),
  locale: z.enum(["de", "fr", "en"]),
});

export const verifyShootCodeSchema = z.object({
  email,
  code: z.string().trim().regex(/^\d{6}$/),
});

// Same rule as the register form. The name as the visitor last typed it:
// sends after the first leave the account untouched, so a corrected name
// arrives here (absent after a reload on the password step).
export const initialPasswordSchema = z.object({
  password: z.string().min(8).max(72),
  displayName: displayName.optional(),
});

export type SendShootCodeInput = z.infer<typeof sendShootCodeSchema>;
export type VerifyShootCodeInput = z.infer<typeof verifyShootCodeSchema>;
export type InitialPasswordInput = z.infer<typeof initialPasswordSchema>;

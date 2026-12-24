/**
 * Whole francs from what somebody typed: "3’200", "3 200", "CHF 3200.-",
 * "3200.50". Null when there is no number in it.
 */
export function parseAmount(text: string): number | null {
  // Cents are dropped, not glued on: "950.50" is 950, while "1.200" is 1200.
  const digits = text.replace(/[.,]\d{0,2}\s*$/, "").replace(/\D/g, "");
  return digits ? Number(digits) : null;
}

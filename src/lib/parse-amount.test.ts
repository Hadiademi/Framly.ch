import { describe, expect, it } from "vitest";
import { parseAmount } from "./parse-amount";

describe("parseAmount", () => {
  it.each([
    ["3200", 3200],
    ["3’200", 3200],
    ["3'200", 3200],
    ["1 250 000", 1250000],
    ["1.200", 1200],
    ["950.50", 950],
    ["950,5", 950],
    ["CHF 800.-", 800],
    ["", null],
    ["CHF", null],
  ])("%s", (text, amount) => {
    expect(parseAmount(text)).toBe(amount);
  });
});

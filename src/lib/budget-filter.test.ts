import { describe, expect, it } from "vitest";
import { budgetMaxFilter } from "./budget-filter";

describe("budgetMaxFilter", () => {
  it("keeps the ceiling match and open budgets", () => {
    expect(budgetMaxFilter(1500)).toBe("budget_max_chf.lte.1500,budget_max_chf.is.null");
  });
  it("only interpolates the numeric value", () => {
    expect(budgetMaxFilter(Number("1500.9"))).toBe("budget_max_chf.lte.1500,budget_max_chf.is.null");
    expect(budgetMaxFilter(Number("1500),id.neq.x"))).not.toContain("id.neq");
  });
});

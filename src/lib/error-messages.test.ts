import { describe, expect, it } from "vitest";
import { errorKey } from "./error-messages";

describe("errorKey", () => {
  it("returns known code as-is", () => {
    expect(errorKey("already_bid")).toBe("already_bid");
    expect(errorKey("already_reviewed")).toBe("already_reviewed");
  });

  it("returns unauthorized as-is", () => {
    expect(errorKey("unauthorized")).toBe("unauthorized");
  });

  it("returns quota_reached as-is", () => {
    expect(errorKey("quota_reached")).toBe("quota_reached");
  });

  it("keeps the email-code errors (order form without an account)", () => {
    expect(errorKey("invalid_code")).toBe("invalid_code");
    expect(errorKey("needs_password")).toBe("needs_password");
  });

  it("collapses raw DB error to generic", () => {
    expect(
      errorKey('duplicate key value violates unique constraint "x"')
    ).toBe("generic");
  });

  it("collapses empty string to generic", () => {
    expect(errorKey("")).toBe("generic");
  });
});

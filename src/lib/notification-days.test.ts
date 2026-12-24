import { describe, expect, it } from "vitest";
import { daysOf } from "./notification-days";

describe("daysOf", () => {
  const now = new Date("2026-12-24T14:00:00Z");

  it("counts Swiss calendar days, not hours", () => {
    expect(daysOf("2026-12-24T09:00:00Z", now)).toBe("today");
    // 23:30 UTC on the 23rd is already the 24th in Zurich.
    expect(daysOf("2026-12-23T23:30:00Z", now)).toBe("today");
    expect(daysOf("2026-12-23T22:30:00Z", now)).toBe("yesterday");
  });

  it("takes the rest of the last seven days together, then the month", () => {
    expect(daysOf("2026-12-22T12:00:00Z", now)).toBe("week");
    expect(daysOf("2026-12-18T12:00:00Z", now)).toBe("week");
    expect(daysOf("2026-12-17T12:00:00Z", now)).toBe("2026-12");
    expect(daysOf("2026-10-01T12:00:00Z", now)).toBe("2026-10");
  });

  it("is not confused by the change to winter time", () => {
    expect(daysOf("2026-10-24T12:00:00Z", new Date("2026-10-25T12:00:00Z"))).toBe("yesterday");
  });

  it("puts a clock that runs ahead under today", () => {
    expect(daysOf("2026-12-25T01:00:00Z", now)).toBe("today");
  });
});

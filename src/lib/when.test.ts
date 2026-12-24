import { describe, expect, it } from "vitest";
import { whenWords } from "./when";

const NOW = new Date("2026-12-24T11:00:00Z");

describe("whenWords", () => {
  it("knows today and yesterday by the Swiss day, not by 24 hours", () => {
    expect(whenWords("2026-12-24T09:24:00Z", NOW, "de")).toMatchObject({ day: "today", time: "10:24" });
    // 00:30 in Zurich is still the evening before in UTC.
    expect(whenWords("2026-12-23T23:30:00Z", NOW, "de").day).toBe("today");
    expect(whenWords("2026-12-23T22:30:00Z", NOW, "de").day).toBe("yesterday");
  });

  it("names the weekday within a week and the date after it", () => {
    expect(whenWords("2026-12-21T12:00:00Z", NOW, "de")).toMatchObject({ day: "week", weekday: "Montag" });
    expect(whenWords("2026-12-18T12:00:00Z", NOW, "fr")).toMatchObject({ day: "week", weekday: "vendredi" });
    expect(whenWords("2026-12-17T12:00:00Z", NOW, "de")).toMatchObject({ day: "older", date: "17. Dezember" });
    expect(whenWords("2025-12-17T12:00:00Z", NOW, "en")).toMatchObject({ day: "older", date: "17 December 2025" });
  });

  it("takes a clock that runs ahead as today", () => {
    expect(whenWords("2026-12-25T12:00:00Z", NOW, "de").day).toBe("today");
  });
});

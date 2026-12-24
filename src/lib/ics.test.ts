import { describe, expect, it } from "vitest";
import { buildShootIcs } from "@/lib/ics";

const shoot = {
  uid: "s1",
  title: "Hochzeit in Chur",
  date: "2027-06-19",
  stamp: "2026-12-24T10:00:00.000Z",
};

describe("buildShootIcs", () => {
  it("takes the whole day while the hour is open", () => {
    const ics = buildShootIcs({ ...shoot, startTime: null, durationHours: 4 });
    expect(ics).toContain("DTSTART;VALUE=DATE:20270619\r\n");
    expect(ics).not.toContain("DTEND");
  });

  it("runs from its hour for as long as it takes, in summer time", () => {
    const ics = buildShootIcs({ ...shoot, startTime: "17:30:00", durationHours: 4 });
    expect(ics).toContain("DTSTART:20270619T153000Z\r\n");
    expect(ics).toContain("DTEND:20270619T193000Z\r\n");
  });

  it("and in winter time, over midnight", () => {
    const ics = buildShootIcs({ ...shoot, date: "2027-01-09", startTime: "20:00", durationHours: 6 });
    expect(ics).toContain("DTSTART:20270109T190000Z\r\n");
    expect(ics).toContain("DTEND:20270110T010000Z\r\n");
  });
});

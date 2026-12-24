import { describe, expect, it } from "vitest";
import { clockAt, framesAt, FRAME_COUNT, hourOf, lightAt, printShadow, sunVector } from "@/lib/landing/sun";

describe("landing sun", () => {
  it("stands in the east in the morning and in the west in the evening", () => {
    expect(sunVector(7).x).toBeGreaterThan(0.5);
    expect(sunVector(19.5).x).toBeLessThan(-0.5);
    expect(sunVector(13.5).y).toBeLessThan(0);
  });

  it("names the light", () => {
    expect([6, 8, 10, 13.5, 17, 19.5, 21].map(lightAt)).toEqual([
      "golden", "morningLight", "morning", "midday", "afternoon", "eveningLight", "golden",
    ]);
  });

  it("shows quarters of an hour", () => {
    expect([6, 9.25, 19.5, 20.99].map(clockAt)).toEqual(["06:00", "09:15", "19:30", "20:45"]);
  });

  it("reads a clock time back", () => {
    expect(["06:00", "09:15", "20:45"].map((time) => clockAt(hourOf(time)))).toEqual([
      "06:00", "09:15", "20:45",
    ]);
  });

  it("casts the shadow away from the sun, longer when it is low", () => {
    const dx = (hour: number) => Number(/, (-?[\d.]+)px/.exec(printShadow(hour))![1]);
    expect(dx(7)).toBeLessThan(0);
    expect(dx(19.5)).toBeGreaterThan(0);
    expect(dx(20.5)).toBeGreaterThan(dx(17));
  });

  it("blends between two half hours and stays inside the pictures", () => {
    expect(framesAt(6)).toEqual({ from: 0, to: 1, blend: 0 });
    expect(framesAt(19.75)).toEqual({ from: 27, to: 28, blend: 0.5 });
    expect(framesAt(21)).toEqual({ from: FRAME_COUNT - 1, to: FRAME_COUNT - 1, blend: 0 });
    expect(framesAt(30).from).toBe(FRAME_COUNT - 1);
  });
});

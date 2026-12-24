import { describe, expect, it } from "vitest";
import { parseClock } from "./parse-clock";

describe("parseClock", () => {
  it("reads a time however it is written", () => {
    const written = {
      "9": "09:00",
      "09:30": "09:30",
      "9.30": "09:30",
      "9,15": "09:15",
      "17h30": "17:30",
      "17h": "17:00",
      "17 h 30": "17:30",
      "1930": "19:30",
      "930": "09:30",
      "19 Uhr": "19:00",
      " 7:05 ": "07:05",
      "5 pm": "17:00",
      "5:30 p.m.": "17:30",
      "12am": "00:00",
      "0:00": "00:00",
      "23:59": "23:59",
    };
    for (const [text, time] of Object.entries(written)) expect(parseClock(text), text).toBe(time);
  });

  it("knows what is none", () => {
    for (const text of ["", " ", "abends", "25", "24:00", "19:60", "193", "19:3", "19305", "13 pm", "m", "7m"]) {
      expect(parseClock(text), text).toBeNull();
    }
  });
});

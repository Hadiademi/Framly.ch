import { describe, expect, it } from "vitest";
import { SHOOT_FORM_EVENTS, summarizeShootFormFunnel } from "./shoot-form-events";

describe("summarizeShootFormFunnel", () => {
  it("returns all events in order with zeros", () => {
    const out = summarizeShootFormFunnel([]);
    expect(out.map((r) => r.event)).toEqual([...SHOOT_FORM_EVENTS]);
    expect(out.every((r) => r.visitors === 0 && r.clients === 0)).toBe(true);
  });

  it("counts a visit once per event even if repeated", () => {
    const out = summarizeShootFormFunnel([
      { visit_id: "a", event: "step_1", signed_in: false },
      { visit_id: "a", event: "step_1", signed_in: false },
    ]);
    expect(out[0]).toEqual({ event: "step_1", visitors: 1, clients: 0 });
  });

  it("splits visitors and clients", () => {
    const out = summarizeShootFormFunnel([
      { visit_id: "a", event: "step_2", signed_in: false },
      { visit_id: "b", event: "step_2", signed_in: true },
      { visit_id: "c", event: "step_2", signed_in: true },
    ]);
    expect(out[1]).toEqual({ event: "step_2", visitors: 1, clients: 2 });
  });

  it("ignores unknown events", () => {
    const out = summarizeShootFormFunnel([
      { visit_id: "a", event: "nope", signed_in: false },
    ]);
    expect(out).toHaveLength(8);
    expect(out.every((r) => r.visitors === 0 && r.clients === 0)).toBe(true);
  });
});

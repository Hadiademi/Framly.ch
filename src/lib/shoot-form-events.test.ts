import { describe, expect, it } from "vitest";
import {
  SHOOT_FORM_EVENTS,
  claimShootFormEvent,
  endShootFormVisit,
  funnelTable,
  shootFormVisit,
} from "./shoot-form-events";

describe("funnelTable", () => {
  it("returns all events in funnel order with zeros when nothing was counted", () => {
    const out = funnelTable([]);
    expect(out.map((r) => r.event)).toEqual([...SHOOT_FORM_EVENTS]);
    expect(out.every((r) => r.visitors === 0 && r.clients === 0)).toBe(true);
    expect(out.every((r) => r.visitorsPct === null && r.clientsPct === null)).toBe(true);
  });

  it("puts the database rows in funnel order, whatever order they come in", () => {
    const out = funnelTable([
      { event: "published", visitors: 1, clients: 2 },
      { event: "step_1", visitors: 10, clients: 4 },
    ]);
    expect(out[0]).toMatchObject({ event: "step_1", visitors: 10, clients: 4 });
    expect(out[7]).toMatchObject({ event: "published", visitors: 1, clients: 2 });
    expect(out[1]).toMatchObject({ event: "step_2", visitors: 0, clients: 0 });
  });

  it("computes the % of the previous step within each group, not over both", () => {
    const out = funnelTable([
      { event: "step_1", visitors: 10, clients: 4 },
      { event: "step_2", visitors: 5, clients: 4 },
    ]);
    // Visitors 5 of 10, clients 4 of 4 (combined would say 9 of 14 = 64 %).
    expect(out[1].visitorsPct).toBe(50);
    expect(out[1].clientsPct).toBe(100);
  });

  it("has no % for the first step, nor after a step nobody reached", () => {
    const out = funnelTable([
      { event: "step_1", visitors: 3, clients: 0 },
      { event: "step_2", visitors: 1, clients: 2 },
    ]);
    expect(out[0].visitorsPct).toBeNull();
    expect(out[0].clientsPct).toBeNull();
    expect(out[1].visitorsPct).toBe(33);
    expect(out[1].clientsPct).toBeNull();
  });

  it("ignores unknown events", () => {
    const out = funnelTable([{ event: "nope", visitors: 5, clients: 5 }]);
    expect(out).toHaveLength(8);
    expect(out.every((r) => r.visitors === 0 && r.clients === 0)).toBe(true);
  });
});

describe("claimShootFormEvent", () => {
  function session() {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
  }
  let n = 0;
  const newId = () => `visit-${++n}`;

  it("reports each event once per visit, under one visit id", () => {
    const store = session();
    const first = claimShootFormEvent(store, "step_1", newId);
    expect(first).not.toBeNull();
    expect(claimShootFormEvent(store, "step_1", newId)).toBeNull();
    expect(claimShootFormEvent(store, "step_2", newId)).toBe(first);
  });

  // A second order in the same tab is a new visit: without this its steps
  // were never counted (each event already "sent" for the tab).
  it("after published, the next order in the same tab counts again as a new visit", () => {
    const store = session();
    const first = claimShootFormEvent(store, "step_1", newId);
    expect(shootFormVisit(store)).toBe(first);
    endShootFormVisit(store);
    expect(shootFormVisit(store)).toBeNull();

    const second = claimShootFormEvent(store, "step_1", newId);
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(shootFormVisit(store)).toBe(second);
  });

  it("survives a broken sent list", () => {
    const store = session();
    store.setItem("rintakez:shoot-form-sent", "{not json");
    expect(claimShootFormEvent(store, "step_1", newId)).not.toBeNull();
  });
});

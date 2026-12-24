import { describe, expect, it } from "vitest";
import {
  isOver,
  mostUrgent,
  shootStage,
  waitsForClient,
  type ShootStage,
} from "./shoot-stage";

const TODAY = "2026-12-24";
const shoot = {
  status: "open" as const,
  shoot_date: "2027-01-14",
  is_suspended: false,
  offers: 0,
  reviewed: false,
};

describe("shootStage", () => {
  it.each<[string, Partial<Omit<typeof shoot, "status">> & { status?: "open" | "assigned" | "completed" | "cancelled" }, ShootStage]>([
    ["an open shoot without offers", {}, "waiting"],
    ["an open shoot with offers", { offers: 2 }, "offers"],
    ["an open shoot on its own day", { shoot_date: TODAY, offers: 1 }, "offers"],
    ["an open shoot after its day, offers or not", { shoot_date: "2026-12-23", offers: 1 }, "expired"],
    ["a suspended shoot", { is_suspended: true, offers: 1 }, "blocked"],
    ["a booking ahead", { status: "assigned" }, "booked"],
    ["a booking on its day", { status: "assigned", shoot_date: TODAY }, "booked"],
    ["a booking after its day", { status: "assigned", shoot_date: "2026-12-23" }, "finish"],
    ["a closed shoot without a rating", { status: "completed" }, "review"],
    ["a closed and rated shoot", { status: "completed", reviewed: true }, "done"],
    ["a cancelled shoot, even a suspended one", { status: "cancelled", is_suspended: true }, "cancelled"],
  ])("%s", (_, change, stage) => {
    expect(shootStage({ ...shoot, ...change }, TODAY)).toBe(stage);
  });
});

describe("isOver", () => {
  it("counts closed and cancelled shoots, not a booking that still has to be closed", () => {
    expect((["review", "done", "cancelled"] as const).every(isOver)).toBe(true);
    expect((["offers", "waiting", "expired", "blocked", "booked", "finish"] as const).some(isOver)).toBe(false);
  });
});

describe("waitsForClient", () => {
  it("is what stands still until the client acts", () => {
    expect((["offers", "finish", "expired"] as const).every(waitsForClient)).toBe(true);
    expect((["waiting", "booked", "blocked", "review", "done", "cancelled"] as const).some(waitsForClient)).toBe(false);
  });
});

describe("mostUrgent", () => {
  const at = (stage: ShootStage, shoot_date: string) => ({ stage, shoot_date });

  it("puts offers before everything else", () => {
    const offers = at("offers", "2027-06-19");
    expect(mostUrgent([at("booked", "2026-12-28"), at("waiting", "2027-01-02"), offers])).toBe(offers);
  });

  it("takes the next date within a stage and leaves the list as it was", () => {
    const later = at("booked", "2027-03-01");
    const next = at("booked", "2027-01-05");
    const list = [later, next];
    expect(mostUrgent(list)).toBe(next);
    expect(list).toEqual([later, next]);
  });

  it("takes the latest where the day has passed", () => {
    const latest = at("review", "2026-12-01");
    expect(mostUrgent([at("review", "2026-05-01"), latest])).toBe(latest);
  });

  it("is null when everything is done", () => {
    expect(mostUrgent([at("done", "2026-01-01"), at("cancelled", "2026-02-01")])).toBeNull();
    expect(mostUrgent([])).toBeNull();
  });
});

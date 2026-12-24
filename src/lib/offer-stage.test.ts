import { describe, expect, it } from "vitest";
import { offerStage } from "./offer-stage";

const TODAY = "2026-12-24";
const shoot = (status: "open" | "assigned" | "completed" | "cancelled", shoot_date = "2027-01-03") => ({
  status,
  shoot_date,
});

describe("offerStage", () => {
  it("waits for an answer up to the day of the shoot", () => {
    expect(offerStage("pending", shoot("open"), TODAY)).toBe("waiting");
    expect(offerStage("pending", shoot("open", TODAY), TODAY)).toBe("waiting");
    expect(offerStage("pending", shoot("open", "2026-12-23"), TODAY)).toBe("expired");
  });

  it("stays booked until the client closes the shoot", () => {
    expect(offerStage("accepted", shoot("assigned"), TODAY)).toBe("booked");
    expect(offerStage("accepted", shoot("assigned", "2026-12-01"), TODAY)).toBe("booked");
    expect(offerStage("accepted", shoot("completed", "2026-12-01"), TODAY)).toBe("done");
  });

  it("lets a cancelled shoot overrule the offer", () => {
    expect(offerStage("pending", shoot("cancelled"), TODAY)).toBe("cancelled");
    expect(offerStage("accepted", shoot("cancelled"), TODAY)).toBe("cancelled");
  });

  it("knows the answer even when the shoot can no longer be read", () => {
    expect(offerStage("declined", null, TODAY)).toBe("declined");
    expect(offerStage("withdrawn", null, TODAY)).toBe("withdrawn");
    expect(offerStage("pending", null, TODAY)).toBe("hidden");
  });
});

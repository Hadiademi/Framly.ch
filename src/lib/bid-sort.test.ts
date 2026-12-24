import { describe, expect, it } from "vitest";
import { sortBids, type SortableBid } from "./bid-sort";

type Bid = SortableBid & { id: string };

const A: Bid = {
  id: "a",
  amountChf: 3800,
  createdAt: "2026-07-01T10:00:00Z",
  km: 114,
  rating: { avg: 4.2, count: 5 },
};
const B: Bid = {
  id: "b",
  amountChf: 2900,
  createdAt: "2026-07-02T10:00:00Z",
  km: null,
  rating: { avg: 4.8, count: 12 },
};
const C: Bid = {
  id: "c",
  amountChf: 5600,
  createdAt: "2026-07-03T10:00:00Z",
  km: 9,
  rating: { avg: 0, count: 0 },
};

const ids = (bids: Bid[]) => bids.map((b) => b.id);

describe("sortBids", () => {
  it("near: shortest way first, unknown distances last", () => {
    expect(ids(sortBids([A, B, C], "near"))).toEqual(["c", "a", "b"]);
  });

  it("near: orders offers from the same distance by price", () => {
    const x = { ...A, id: "x", km: null };
    const y = { ...B, id: "y", km: null };
    expect(ids(sortBids([x, y], "near"))).toEqual(["y", "x"]);
  });

  it("price: cheapest first", () => {
    expect(ids(sortBids([A, B, C], "price"))).toEqual(["b", "a", "c"]);
  });

  it("rating: highest average first, then most reviews", () => {
    expect(ids(sortBids([A, B, C], "rating"))).toEqual(["b", "a", "c"]);
    const more = { ...A, id: "more", rating: { avg: 4.2, count: 6 } };
    expect(ids(sortBids([A, more], "rating"))).toEqual(["more", "a"]);
  });

  it("newest: most recent bid first", () => {
    expect(ids(sortBids([A, B, C], "newest"))).toEqual(["c", "b", "a"]);
  });

  it("does not mutate the input array", () => {
    const input = [A, B, C];
    const snapshot = [...input];
    sortBids(input, "price");
    expect(input).toEqual(snapshot);
  });

  it("breaks equal prices by higher rating", () => {
    const x = { ...A, id: "x", amountChf: 3000, rating: { avg: 3.0, count: 2 } };
    const y = { ...A, id: "y", amountChf: 3000, rating: { avg: 4.5, count: 2 } };
    expect(ids(sortBids([x, y], "price"))).toEqual(["y", "x"]);
  });
});

/**
 * How a client can order the offers on a shoot. None is a recommendation:
 * the page never marks an offer as the best one.
 * - "near": the shortest way to the shoot; unknown distances come last
 * - "price": the lowest price
 * - "rating": the best average rating, then the most ratings
 * - "newest": the latest to arrive
 */
export type BidSortMode = "near" | "price" | "rating" | "newest";

export type SortableBid = {
  amountChf: number;
  /** ISO timestamp the bid was submitted. */
  createdAt: string;
  km: number | null;
  rating: { avg: number; count: number };
};

const byNewest = (a: SortableBid, b: SortableBid) =>
  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
const byPrice = (a: SortableBid, b: SortableBid) => a.amountChf - b.amountChf;

// Each ends in a tiebreaker, so the same offers always stand in the same order.
const COMPARE: Record<BidSortMode, (a: SortableBid, b: SortableBid) => number> = {
  near: (a, b) =>
    a.km === b.km ? byPrice(a, b) || byNewest(a, b) : (a.km ?? Infinity) - (b.km ?? Infinity),
  price: (a, b) => byPrice(a, b) || b.rating.avg - a.rating.avg || byNewest(a, b),
  rating: (a, b) =>
    b.rating.avg - a.rating.avg || b.rating.count - a.rating.count || byPrice(a, b),
  newest: (a, b) => byNewest(a, b) || byPrice(a, b),
};

/** A new array; the input stays as it is. */
export function sortBids<T extends SortableBid>(bids: readonly T[], mode: BidSortMode): T[] {
  return [...bids].sort(COMPARE[mode]);
}

import type { Database } from "@/lib/supabase/database.types";

/**
 * Where one of a photographer's offers stands, from the photographer's side.
 * The shoot has the last word: an accepted offer on a finished shoot is no
 * booking any more, and nobody answers one on a cancelled shoot.
 */
export type OfferStage =
  | "waiting"
  | "booked"
  | "done"
  | "declined"
  | "withdrawn"
  | "cancelled"
  /** Nobody answered before the day of the shoot. */
  | "expired"
  /** Taken off the marketplace: the photographer may not see it any more. */
  | "hidden";

type Enums = Database["public"]["Enums"];

/** `today` is the Swiss calendar day, from zurichDateString(). */
export function offerStage(
  status: Enums["bid_status"],
  shoot: { status: Enums["shoot_status"]; shoot_date: string } | null,
  today: string
): OfferStage {
  if (status === "withdrawn" || status === "declined") return status;
  if (!shoot) return "hidden";
  if (shoot.status === "cancelled") return "cancelled";
  if (status === "accepted") return shoot.status === "completed" ? "done" : "booked";
  return shoot.shoot_date < today ? "expired" : "waiting";
}

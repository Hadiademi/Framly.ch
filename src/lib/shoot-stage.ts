import type { Database } from "@/lib/supabase/database.types";

/**
 * Where one of a client's shoots stands, from the client's side: what it is
 * waiting for, not only what the status column says.
 */
export type ShootStage =
  /** Prices are in, the client has to choose. */
  | "offers"
  /** Online, nobody has sent a price yet. */
  | "waiting"
  /** Still open, but its date has passed: it takes no more offers (RLS). */
  | "expired"
  /** Taken off the marketplace by Framly. */
  | "blocked"
  | "booked"
  /** Booked and the day is over: to be closed by the client. */
  | "finish"
  /** Closed, not rated yet. */
  | "review"
  | "done"
  | "cancelled";

type Stageable = {
  status: Database["public"]["Enums"]["shoot_status"];
  shoot_date: string;
  is_suspended: boolean;
  /** Offers still waiting for an answer. */
  offers: number;
  reviewed: boolean;
};

/** `today` is the Swiss calendar day, from zurichDateString(). */
export function shootStage(
  { status, shoot_date, is_suspended, offers, reviewed }: Stageable,
  today: string
): ShootStage {
  if (status === "cancelled") return "cancelled";
  if (status === "completed") return reviewed ? "done" : "review";
  if (status === "assigned") return shoot_date < today ? "finish" : "booked";
  if (is_suspended) return "blocked";
  if (shoot_date < today) return "expired";
  return offers > 0 ? "offers" : "waiting";
}

const OVER: ReadonlySet<ShootStage> = new Set(["review", "done", "cancelled"]);

/** Nothing happens with it any more, apart from a rating. */
export function isOver(stage: ShootStage): boolean {
  return OVER.has(stage);
}

const WAITS: ReadonlySet<ShootStage> = new Set(["offers", "finish", "expired"]);

/** It goes no further until the client does something. */
export function waitsForClient(stage: ShootStage): boolean {
  return WAITS.has(stage);
}

/** What the start page speaks about first. */
const URGENCY: readonly ShootStage[] = [
  "offers",
  "finish",
  "booked",
  "waiting",
  "expired",
  "blocked",
  "review",
];

/**
 * The one shoot the client should see first: the most urgent stage, and in it
 * the next date, or the latest where the day has passed anyway. Null when
 * everything is done.
 */
export function mostUrgent<T extends { stage: ShootStage; shoot_date: string }>(
  shoots: readonly T[]
): T | null {
  for (const stage of URGENCY) {
    const byDate = shoots
      .filter((s) => s.stage === stage)
      .sort((a, b) => a.shoot_date.localeCompare(b.shoot_date));
    const first = byDate.at(stage === "expired" || stage === "review" ? -1 : 0);
    if (first) return first;
  }
  return null;
}

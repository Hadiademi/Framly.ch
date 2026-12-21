/** Steps of the order form that we count, in funnel order. */
export const SHOOT_FORM_EVENTS = [
  "step_1",
  "step_2",
  "step_3",
  "account",
  "code_sent",
  "code_ok",
  "password",
  "published",
] as const;

export type ShootFormEvent = (typeof SHOOT_FORM_EVENTS)[number];

export function isShootFormEvent(value: unknown): value is ShootFormEvent {
  return (
    typeof value === "string" &&
    (SHOOT_FORM_EVENTS as readonly string[]).includes(value)
  );
}

/** One row of admin_shoot_form_funnel(): distinct visits that reached `event`. */
export type FunnelCount = { event: string; visitors: number; clients: number };

export type FunnelRow = {
  event: ShootFormEvent;
  visitors: number;
  clients: number;
  /** % of the group's visits on the previous step; null for the first step or after 0. */
  visitorsPct: number | null;
  clientsPct: number | null;
};

function percentOf(count: number, previous: number | undefined): number | null {
  return previous ? Math.round((count / previous) * 100) : null;
}

/**
 * The admin table: every event in funnel order (zeros for those without
 * rows; unknown events are ignored), each group with its own % of the
 * previous step. The counting itself, with each visit classified once as a
 * visitor or a client, happens in the database (admin_shoot_form_funnel).
 */
export function funnelTable(counts: FunnelCount[]): FunnelRow[] {
  const byEvent = new Map(counts.map((c) => [c.event, c]));
  const rows = SHOOT_FORM_EVENTS.map((event) => ({
    event,
    visitors: byEvent.get(event)?.visitors ?? 0,
    clients: byEvent.get(event)?.clients ?? 0,
  }));
  return rows.map((row, i) => ({
    ...row,
    visitorsPct: percentOf(row.visitors, rows[i - 1]?.visitors),
    clientsPct: percentOf(row.clients, rows[i - 1]?.clients),
  }));
}

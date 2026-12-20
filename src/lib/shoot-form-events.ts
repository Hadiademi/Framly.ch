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

/**
 * Distinct visits per event, split by signed-in state. Always returns all
 * events in funnel order; unknown events are ignored.
 */
export function summarizeShootFormFunnel(
  rows: { visit_id: string; event: string; signed_in: boolean }[]
): { event: ShootFormEvent; visitors: number; clients: number }[] {
  const visitors = new Map<string, Set<string>>();
  const clients = new Map<string, Set<string>>();
  for (const e of SHOOT_FORM_EVENTS) {
    visitors.set(e, new Set());
    clients.set(e, new Set());
  }
  for (const r of rows) {
    const bucket = (r.signed_in ? clients : visitors).get(r.event);
    bucket?.add(r.visit_id);
  }
  return SHOOT_FORM_EVENTS.map((event) => ({
    event,
    visitors: visitors.get(event)!.size,
    clients: clients.get(event)!.size,
  }));
}

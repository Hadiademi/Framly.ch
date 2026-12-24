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

const VISIT_KEY = "rintakez:shoot-form-visit";
const SENT_KEY = "rintakez:shoot-form-sent";

/** The part of sessionStorage the tracking needs. */
export type VisitStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What the form reports itself; "published" is counted where the order is saved. */
export type ShootFormStep = Exclude<ShootFormEvent, "published">;

/** The visit the order belongs to, to be sent along with it. */
export function shootFormVisit(storage: VisitStorage): string | null {
  return storage.getItem(VISIT_KEY);
}

/** A published order ends the visit: a second one in the same tab is a new visit. */
export function endShootFormVisit(storage: VisitStorage): void {
  storage.removeItem(VISIT_KEY);
  storage.removeItem(SENT_KEY);
}

/**
 * Whether `event` is reported for this visit, and under which visit id: each
 * event at most once per visit (one browser-tab session, or less: see
 * endShootFormVisit). Returns the visit id to report with, or null when
 * already reported.
 */
export function claimShootFormEvent(
  storage: VisitStorage,
  event: ShootFormStep,
  newId: () => string
): string | null {
  let visitId = shootFormVisit(storage);
  if (!visitId) {
    visitId = newId();
    storage.setItem(VISIT_KEY, visitId);
  }
  let sent: string[] = [];
  try {
    const raw = JSON.parse(storage.getItem(SENT_KEY) ?? "[]");
    if (Array.isArray(raw)) sent = raw.filter((x) => typeof x === "string");
  } catch {
    sent = [];
  }
  if (sent.includes(event)) return null;
  storage.setItem(SENT_KEY, JSON.stringify([...sent, event]));
  return visitId;
}

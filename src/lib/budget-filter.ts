/**
 * PostgREST `or` filter for "budget up to X": the shoot's ceiling fits within X,
 * or the client left the budget open (null). Only the validated numeric value is
 * interpolated, never the raw query-string parameter.
 */
export function budgetMaxFilter(n: number): string {
  return `budget_max_chf.lte.${Math.floor(n)},budget_max_chf.is.null`;
}

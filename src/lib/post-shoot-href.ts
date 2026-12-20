/**
 * Where an "Auftrag erstellen" link leads for this viewer. Visitors go straight
 * to the form and sign up at its end; photographers cannot post, so they get
 * the open shoots.
 */
export function postShootHref(role: string | null | undefined): string {
  return !role || role === "client" ? "/shoots/new" : "/shoots";
}

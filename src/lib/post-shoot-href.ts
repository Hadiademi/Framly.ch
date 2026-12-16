/**
 * Where an "Auftrag erstellen" link leads for this viewer. Visitors need an
 * account first; photographers cannot post, so they get the open shoots.
 */
export function postShootHref(role: string | null | undefined): string {
  if (!role) return "/register";
  return role === "client" ? "/shoots/new" : "/shoots";
}

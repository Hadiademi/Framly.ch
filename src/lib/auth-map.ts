import { spreadDots } from "@/components/kit/map";
import { getLandingPhotographers } from "@/lib/landing-photographers";
import { getLandingShoots } from "@/lib/landing-shoots";
import type { Place } from "@/lib/swiss-places";

export type AuthMapDot = Pick<Place, "x" | "y">;

const dots = (items: readonly { place: Place | null }[]): AuthMapDot[] =>
  spreadDots(items).map(({ place: { x, y } }) => ({ x, y }));

/**
 * Where photographers work and where shoots are open, for the map beside
 * sign-in and registration. Only an extra: when it cannot be read, the map
 * stands there without dots and people still get in.
 */
export async function getAuthMapDots(): Promise<{
  photographers: AuthMapDot[];
  shoots: AuthMapDot[];
}> {
  const [photographers, shoots] = await Promise.all([
    getLandingPhotographers().then(({ people }) => dots(people), () => []),
    getLandingShoots().then(dots, () => []),
  ]);
  return { photographers, shoots };
}

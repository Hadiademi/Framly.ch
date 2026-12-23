import type { LandingPhotographer, LandingTypePhotos } from "@/lib/landing-photographers";
import type { Place } from "@/lib/swiss-places";

export type { LandingPhotographer, LandingTypePhotos };

/** Who looks at the page; null for a visitor. */
export type Viewer = "client" | "photographer" | null;

/** Which half of the marketplace the page shows. */
export type Side = "client" | "photographer";

/** An open shoot, with its texts already in the page's language. */
export type LandingShoot = {
  id: string;
  /** "Hochzeit" */
  kind: string;
  city: string;
  place: Place | null;
  /** False when only the canton is known; no distance is shown then. */
  exact: boolean;
  /** "12. Juni 2027, 8 Stunden" */
  when: string;
  budget: string;
  isNew: boolean;
};

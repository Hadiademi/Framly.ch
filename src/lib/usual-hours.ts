import type { CreateShootInput } from "@/lib/validation/shoot";

/** How long a shoot of a type mostly takes: what the form starts from. */
const HOURS: Partial<Record<CreateShootInput["type"], number>> = {
  wedding: 8,
  portrait: 2,
  family: 2,
  architecture: 3,
};

export const usualHours = (type: CreateShootInput["type"] | undefined): number =>
  (type && HOURS[type]) ?? 4;

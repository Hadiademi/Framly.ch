import { z } from "zod";
import { CANTONS, DISCIPLINES, SHOOT_TYPES } from "./photographer";

// An emptied <input type="number" valueAsNumber> arrives as NaN; treat it as
// "not provided" so an open budget (budgetUnclear) can leave both blank.
const optionalBudget = z.preprocess(
  (v) => (v === "" || v === null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
  z.coerce.number().int().positive().max(1000000).optional()
);

// A blank title is allowed: the server then builds one from type and city.
const optionalTitle = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().trim().min(3).max(120).optional()
);

export const createShootSchema = z
  .object({
    title: optionalTitle,
    type: z.enum(SHOOT_TYPES),
    discipline: z.enum(DISCIPLINES),
    brief: z.string().min(10).max(4000),
    locationCity: z.string().min(1).max(120),
    // Empty or a four-digit Swiss postcode.
    locationPostcode: z.string().regex(/^([0-9]{4})?$/, "v:postcode").optional(),
    canton: z.enum(CANTONS),
    // A blank date is "required", not "in the past": stop at min(1).
    shootDate: z.string().min(1, { abort: true }).refine((d) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const parsed = new Date(d + "T00:00:00");
      return !Number.isNaN(parsed.getTime()) && parsed >= today;
    }, "v:dateMustBeFuture"),
    // "17:30" in Swiss time, or empty while the client does not know it yet.
    startTime: z
      .string()
      .regex(/^(([01][0-9]|2[0-3]):[0-5][0-9])?$/)
      .optional(),
    durationHours: z.coerce.number().int().min(1).max(24),
    // "Noch unklar": the client leaves the budget open; both numbers are then
    // ignored (the actions store null/null).
    budgetUnclear: z.boolean().default(false),
    budgetMinChf: optionalBudget,
    budgetMaxChf: optionalBudget,
  })
  .superRefine((v, ctx) => {
    if (v.budgetUnclear) return;
    if (v.budgetMinChf === undefined)
      ctx.addIssue({ code: "custom", path: ["budgetMinChf"], message: "v:required" });
    if (v.budgetMaxChf === undefined)
      ctx.addIssue({ code: "custom", path: ["budgetMaxChf"], message: "v:required" });
    if (
      v.budgetMinChf !== undefined &&
      v.budgetMaxChf !== undefined &&
      v.budgetMaxChf < v.budgetMinChf
    )
      ctx.addIssue({ code: "custom", path: ["budgetMaxChf"], message: "v:budgetRange" });
  });

export type CreateShootInput = z.infer<typeof createShootSchema>;

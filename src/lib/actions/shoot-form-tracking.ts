"use server";

import { getSessionUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestIp } from "@/lib/request-ip";
import { isShootFormEvent, type ShootFormEvent } from "@/lib/shoot-form-events";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCALES = ["de", "fr", "en"];

/**
 * Count one step of the order form. Anonymous visitors call this, so it
 * validates everything, rate limits per IP, and never throws or reports an
 * error to the caller: tracking must not be able to break the form.
 */
export async function trackShootFormEvent(input: {
  visitId: string;
  event: ShootFormEvent;
  locale: string;
}): Promise<void> {
  try {
    if (typeof input?.visitId !== "string" || !UUID.test(input.visitId)) return;
    if (!isShootFormEvent(input.event)) return;
    if (!LOCALES.includes(input.locale)) return;

    const ip = await getRequestIp();
    if (!(await rateLimit(`sfe:${ip}`, 120, 3_600_000))) return;

    const admin = createAdminClient();
    if (!admin) return;

    const user = await getSessionUser();
    await admin.from("shoot_form_events").insert({
      visit_id: input.visitId,
      event: input.event,
      signed_in: !!user,
      locale: input.locale,
    });
  } catch {
    // best effort
  }
}

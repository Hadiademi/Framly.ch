import "server-only";
import { CONTACT_EMAIL } from "@/lib/contact";
import { escapeHtml, sendEmail } from "@/lib/email";
import { formatBudget, formatSwissDate } from "@/lib/format";
import { captureError } from "@/lib/observability";

/** Internal heads-up to the team for every new order (German only). */
export type NewShootNotice = {
  shootId: string;
  title: string;
  type: string;
  discipline: string;
  city: string;
  canton: string;
  shootDate: string;
  /** "17:30", or null while it is open. */
  startTime: string | null;
  durationHours: number;
  budgetMin: number | null;
  budgetMax: number | null;
  clientName: string;
  clientEmail: string;
};

export function renderNewShootNotice(
  n: NewShootNotice,
  siteUrl: string
): { subject: string; html: string; text: string } {
  const url = `${siteUrl}/de/shoots/${n.shootId}`;
  const rows: [string, string][] = [
    ["Titel", n.title],
    ["Art", `${n.type} / ${n.discipline}`],
    ["Ort", `${n.city} (${n.canton})`],
    ["Datum", formatSwissDate(n.shootDate)],
    ["Beginn", n.startTime ? `${n.startTime} Uhr` : "offen"],
    ["Dauer", `${n.durationHours} Std.`],
    ["Budget", formatBudget(n.budgetMin, n.budgetMax, "offen")],
    ["Kunde", `${n.clientName} <${n.clientEmail}>`],
    ["Link", url],
  ];
  const html =
    `<p>Neuer Auftrag auf Framly:</p><table>` +
    rows
      .map(
        ([k, v]) =>
          `<tr><td><strong>${k}</strong></td><td>${escapeHtml(v)}</td></tr>`
      )
      .join("") +
    `</table>`;
  const text =
    "Neuer Auftrag auf Framly:\n\n" +
    rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  return { subject: `Neuer Auftrag: ${n.title}`, html, text };
}

/** Best-effort: never throws; failures go to captureError. No-op without Resend. */
export async function sendNewShootNotice(n: NewShootNotice): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;
  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://framly.ch";
    const { subject, html, text } = renderNewShootNotice(n, siteUrl);
    await sendEmail(CONTACT_EMAIL, subject, html, text);
  } catch (err) {
    captureError(err, { scope: "email.new_shoot_notice" });
  }
}

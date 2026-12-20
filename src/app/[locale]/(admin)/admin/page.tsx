import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { adminPageClient } from "@/lib/admin/guard";
import { AdminPageHeader } from "@/components/admin-page-header";
import {
  summarizeShootFormFunnel,
  type ShootFormEvent,
} from "@/lib/shoot-form-events";

export const dynamic = "force-dynamic";

function Metric({
  value,
  label,
}: {
  value: number | string;
  label: string;
}) {
  return (
    <div className="border border-line p-5">
      <div className="tabular text-3xl font-semibold text-ink">{value}</div>
      <div className="label mt-1 text-mute">{label}</div>
    </div>
  );
}

// Renders a median that may be null (no data yet) as an em dash instead of 0,
// so "no shoots have received a bid yet" isn't confused with "0 hours".
function formatMedian(value: number | null): string {
  if (value === null) return "—";
  return String(Math.round(value * 10) / 10);
}

// Hours-to-first-bid, formatted at a sensible unit: minutes when under an
// hour, hours (1 decimal) under a day, otherwise whole days.
function formatHours(value: number | null): string {
  if (value === null) return "—";
  if (value < 1) return `${Math.round(value * 60)}m`;
  if (value < 24) return `${Math.round(value * 10) / 10}h`;
  return `${Math.round((value / 24) * 10) / 10}d`;
}

function Attention({
  value,
  label,
  href,
}: {
  value: number;
  label: string;
  href: string;
}) {
  const urgent = value > 0;
  return (
    <Link
      href={href}
      className={`press flex items-center justify-between border p-4 transition-colors ${
        urgent
          ? "border-accent/40 bg-accent/5 hover:border-accent"
          : "border-line hover:border-mute-2"
      }`}
    >
      <span className="text-sm text-ink">{label}</span>
      <span
        className={`tabular text-xl font-semibold ${urgent ? "text-accent" : "text-mute"}`}
      >
        {value}
      </span>
    </Link>
  );
}

function FunnelTable({
  title,
  rows,
  t,
}: {
  title: string;
  rows: ReturnType<typeof summarizeShootFormFunnel>;
  t: (key: string) => string;
}) {
  return (
    <div className="space-y-2">
      <h3 className="label text-mute">{title}</h3>
      <div className="overflow-x-auto border border-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-mute">
              <th className="p-3 font-medium">{t("formFunnelEvent")}</th>
              <th className="p-3 text-right font-medium">
                {t("formFunnelVisitors")}
              </th>
              <th className="p-3 text-right font-medium">
                {t("formFunnelClients")}
              </th>
              <th className="p-3 text-right font-medium">
                {t("formFunnelPercent")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const prev = i > 0 ? rows[i - 1] : null;
              const prevTotal = prev ? prev.visitors + prev.clients : 0;
              const pct =
                prev && prevTotal > 0
                  ? `${Math.round(((row.visitors + row.clients) / prevTotal) * 100)}%`
                  : "—";
              return (
                <tr key={row.event} className="border-b border-line last:border-0">
                  <td className="p-3 text-ink">
                    {t(`formEvent_${row.event satisfies ShootFormEvent}`)}
                  </td>
                  <td className="tabular p-3 text-right">{row.visitors}</td>
                  <td className="tabular p-3 text-right">{row.clients}</td>
                  <td className="tabular p-3 text-right text-mute">{pct}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function AdminDashboardPage() {
  const t = await getTranslations("admin");
  const admin = await adminPageClient();
  if (!admin) {
    return <p className="text-mute">Service role key not configured.</p>;
  }

  const head = { count: "exact" as const, head: true };
  const now = new Date().getTime();
  const days = (n: number) => new Date(now - n * 86_400_000).toISOString();

  const [
    users,
    photographers,
    shoots,
    openShoots,
    openReports,
    pendingVerifications,
    suspendedUsers,
    failedEmails,
    openDisputes,
    signups7,
    signups30,
    liquidityStats,
    formEvents,
  ] = await Promise.all([
    admin.from("profiles").select("id", head),
    admin.from("profiles").select("id", head).eq("role", "photographer"),
    admin.from("shoots").select("id", head),
    admin.from("shoots").select("id", head).eq("status", "open"),
    admin.from("reports").select("id", head).eq("status", "open"),
    admin
      .from("photographer_details")
      .select("profile_id", head)
      .eq("verification_status", "pending"),
    admin.from("profiles").select("id", head).eq("is_suspended", true),
    admin.from("email_outbox").select("id", head).eq("status", "failed"),
    admin.from("disputes").select("id", head).eq("status", "open"),
    admin.from("profiles").select("id", head).gte("created_at", days(7)),
    admin.from("profiles").select("id", head).gte("created_at", days(30)),
    admin.rpc("admin_liquidity_stats"),
    admin
      .from("shoot_form_events")
      .select("visit_id, event, signed_in, created_at")
      .gte("created_at", days(30))
      .limit(50_000),
  ]);

  const liquidity = liquidityStats.data as {
    zero_bid_open: number;
    median_bids_per_open_shoot: number | null;
    median_hours_to_first_bid: number | null;
    invites_sent_7d: number;
  } | null;

  const formRows = formEvents.data ?? [];
  const since7 = now - 7 * 86_400_000;
  const funnel30 = summarizeShootFormFunnel(formRows);
  const funnel7 = summarizeShootFormFunnel(
    formRows.filter((r) => new Date(r.created_at).getTime() >= since7)
  );

  return (
    <div className="space-y-10">
      <AdminPageHeader eyebrow={t("eyebrowOverview")} title={t("title")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric value={users.count ?? 0} label={t("metricUsers")} />
        <Metric
          value={photographers.count ?? 0}
          label={t("metricPhotographers")}
        />
        <Metric value={shoots.count ?? 0} label={t("metricShoots")} />
        <Metric value={openShoots.count ?? 0} label={t("metricOpenShoots")} />
        <Metric value={signups7.count ?? 0} label={t("metricSignups7")} />
        <Metric value={signups30.count ?? 0} label={t("metricSignups30")} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric
          value={liquidity?.zero_bid_open ?? 0}
          label={t("metricZeroBidOpen")}
        />
        <Metric
          value={formatMedian(liquidity?.median_bids_per_open_shoot ?? null)}
          label={t("metricMedianBidsPerOpenShoot")}
        />
        <Metric
          value={formatHours(liquidity?.median_hours_to_first_bid ?? null)}
          label={t("metricMedianHoursToFirstBid")}
        />
        <Metric
          value={liquidity?.invites_sent_7d ?? 0}
          label={t("metricInvitesSent7")}
        />
      </div>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          {t("needsAttention")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Attention
            value={openReports.count ?? 0}
            label={t("metricReports")}
            href="/admin/reports"
          />
          <Attention
            value={pendingVerifications.count ?? 0}
            label={t("tabVerifications")}
            href="/admin/verifications"
          />
          <Attention
            value={suspendedUsers.count ?? 0}
            label={t("suspendedUsers")}
            href="/admin/users?status=suspended"
          />
          <Attention
            value={failedEmails.count ?? 0}
            label={t("failedEmails")}
            href="/admin/email"
          />
          <Attention
            value={openDisputes.count ?? 0}
            label={t("disputes")}
            href="/admin/disputes"
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          {t("formFunnelTitle")}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <FunnelTable title={t("formFunnelDays7")} rows={funnel7} t={t} />
          <FunnelTable title={t("formFunnelDays30")} rows={funnel30} t={t} />
        </div>
      </section>
    </div>
  );
}

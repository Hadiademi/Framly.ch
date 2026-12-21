import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { adminPageClient } from "@/lib/admin/guard";
import { AdminPageHeader } from "@/components/admin-page-header";
import {
  funnelTable,
  type FunnelRow,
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

function formatPct(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

// Each cell: distinct visits, then the group's % of the previous step.
function FunnelCell({ count, pct, testId }: { count: number; pct: number | null; testId: string }) {
  return (
    <td className="tabular whitespace-nowrap px-2 py-3 text-right sm:px-3">
      <span data-testid={testId}>{count}</span>
      <span className="ml-2 inline-block w-10 text-mute">{formatPct(pct)}</span>
    </td>
  );
}

function FunnelTable({
  title,
  rows,
  t,
}: {
  title: string;
  rows: FunnelRow[];
  t: (key: string) => string;
}) {
  return (
    <div className="space-y-2">
      <h3 className="label text-mute">{title}</h3>
      <div className="overflow-x-auto border border-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-mute">
              <th className="px-2 py-3 font-medium sm:px-3">{t("formFunnelEvent")}</th>
              <th className="px-2 py-3 text-right font-medium sm:px-3">
                {t("formFunnelVisitors")}
              </th>
              <th className="px-2 py-3 text-right font-medium sm:px-3">
                {t("formFunnelClients")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.event} className="border-b border-line last:border-0">
                <td className="px-2 py-3 text-ink sm:px-3">
                  {t(`formEvent_${row.event satisfies ShootFormEvent}`)}
                </td>
                <FunnelCell count={row.visitors} pct={row.visitorsPct} testId="funnel-visitors" />
                <FunnelCell count={row.clients} pct={row.clientsPct} testId="funnel-clients" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-mute">{t("formFunnelPercent")}</p>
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
    formFunnel7,
    formFunnel30,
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
    // Counted in the database: a response is capped at 1000 rows.
    admin.rpc("admin_shoot_form_funnel", { p_since: days(7) }),
    admin.rpc("admin_shoot_form_funnel", { p_since: days(30) }),
  ]);

  const liquidity = liquidityStats.data as {
    zero_bid_open: number;
    median_bids_per_open_shoot: number | null;
    median_hours_to_first_bid: number | null;
    invites_sent_7d: number;
  } | null;

  const funnel7 = funnelTable(formFunnel7.data ?? []);
  const funnel30 = funnelTable(formFunnel30.data ?? []);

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

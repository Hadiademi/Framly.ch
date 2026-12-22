import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { formatBudget, formatSwissDate } from "@/lib/format";
import { shootImage } from "@/lib/shoot-image";
import { NewBadge } from "@/components/new-badge";

export type ShootCardData = {
  id: string;
  title: string;
  type: string;
  discipline?: string;
  location_city: string;
  canton: string;
  shoot_date: string;
  duration_hours?: number;
  budget_min_chf: number | null;
  budget_max_chf: number | null;
};

/** Editorial shoot card (Atelier browse style): grayscale cover, uppercase meta,
 *  large title, CHF range, and an optional boxed offer count. */
export async function ShootCard({
  shoot,
  offersCount,
  coverUrl,
  isNew = false,
  bidSent = false,
}: {
  shoot: ShootCardData;
  offersCount?: number;
  /** Signed URL of the shoot's own uploaded image; stock art when absent. */
  coverUrl?: string | null;
  /** Posted in the last 48 hours (see isNewShoot). */
  isNew?: boolean;
  /** The viewing photographer already sent an offer. */
  bidSent?: boolean;
}) {
  const tShoot = await getTranslations("shoot");

  const meta = [
    shoot.discipline ? tShoot(`disciplines.${shoot.discipline}`) : null,
    shoot.location_city,
    formatSwissDate(shoot.shoot_date),
    shoot.duration_hours
      ? tShoot("hours", { count: shoot.duration_hours })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="group">
      {/* Grayscale editorial cover */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-chip">
        <Image
          src={coverUrl ?? shootImage(shoot.type, shoot.id, 900, 600)}
          alt={shoot.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover grayscale transition-[filter,transform] duration-500 group-hover:grayscale-0 group-hover:scale-[1.02]"
        />
        {(bidSent || isNew) && (
          <div className="absolute left-3 top-3 flex gap-1.5">
            {bidSent ? (
              <span
                data-testid="shoot-card-bid-sent"
                className="label inline-flex items-center gap-1 bg-ink px-2 py-1 text-paper"
              >
                <span aria-hidden="true">✓</span>
                {tShoot("badgeBidSent")}
              </span>
            ) : (
              <NewBadge
                label={tShoot("badgeNew")}
                testId="shoot-card-new"
                className="px-2 py-1"
              />
            )}
          </div>
        )}
      </div>

      <div className="mt-3">
        <p className="label uppercase text-mute">{meta}</p>
        <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-ink">
          {shoot.title}
        </h3>
        <p className="mt-1 tabular text-ink">
          {formatBudget(shoot.budget_min_chf, shoot.budget_max_chf, tShoot("budgetOpen"))}
        </p>
        {offersCount !== undefined && (
          <p className="label mt-2 text-mute">
            {tShoot("bidsCount", { count: offersCount })}
          </p>
        )}
      </div>
    </article>
  );
}

import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getProfile } from "@/lib/auth";
import { getThread } from "@/lib/actions/messages";
import { getThreadShoot, type ThreadShoot } from "@/lib/thread-shoot";
import { formatCHF } from "@/lib/format";
import { MessageThread } from "@/components/message-thread";
import { ShootPicture } from "@/components/kit/shoot-picture";
import { reliefText, whenText } from "@/components/kit/words";

export const dynamic = "force-dynamic";

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [thread, shoot, profile, t, tKit, locale] = await Promise.all([
    getThread(id),
    getThreadShoot(id),
    getProfile(),
    getTranslations("messages"),
    getTranslations("kit"),
    getLocale(),
  ]);
  if (!thread) notFound();

  /** "Gebucht für CHF 1’150", or how it ended. */
  function standing({ status, amountChf }: ThreadShoot): string {
    if (status === "completed") return t("shootCompleted");
    if (status === "cancelled") return t("shootCancelled");
    if (status === "assigned" && amountChf !== null)
      return t("shootBooked", { amount: formatCHF(amountChf) });
    return t("shootReopened");
  }

  return (
    <MessageThread
      thread={thread}
      otherIsPhotographer={profile?.role !== "photographer"}
      picture={
        <ShootPicture
          url={shoot?.coverUrl}
          place={shoot?.place ?? null}
          label={shoot ? reliefText(tKit, shoot.city) : undefined}
          zoom={1300}
        />
      }
      details={
        shoot
          ? `${shoot.city}, ${whenText(tKit, locale, shoot)}. ${standing(shoot)}`
          : null
      }
    />
  );
}

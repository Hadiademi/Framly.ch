import type { User } from "@supabase/supabase-js";
import { getTranslations } from "next-intl/server";
import { CheckoutReturnMoment } from "@/components/checkout-return-moment";
import { Facts } from "@/components/kit/rows";
import { HeadRow, Section, Title } from "@/components/kit/text";
import { ProfileChecklist } from "@/components/profile-checklist";
import { buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { scoreProfileCompleteness } from "@/lib/profile-completeness";
import { EmailRow, LanguageRow, PasswordRow } from "./account-rows";
import { getOwnProfile } from "./data";
import { FreeDays } from "./free-days";
import { MailRows } from "./mail-rows";
import { OpenRows } from "./open-rows";
import { OwnReviews } from "./own-reviews";
import { Part } from "./part";
import { PhotoEditor } from "./photo-editor";
import { PlanRow } from "./plan-row";
import { PublicRows } from "./public-rows";
import { DataPart, Jumps, LeaveRow, OnFramlyRow, passwordState, type OwnAccount } from "./shared";

/** What e-mails about new shoots a plan brings. */
const JOB_MAILS = {
  free: "mailJobsFree",
  basic: "mailJobsDaily",
  standard: "mailJobsNow",
  premium: "mailJobsNow",
} as const;

export async function PhotographerAccount({
  user,
  account,
  avatarUrl,
}: {
  user: User;
  account: OwnAccount;
  avatarUrl: string | null;
}) {
  const [t, tAuth, tPublic, own] = await Promise.all([
    getTranslations("profile"),
    getTranslations("auth"),
    getTranslations("publicProfile"),
    getOwnProfile(account.id),
  ]);
  const { details, plan } = own;
  const email = user.email ?? "";
  const completeness = scoreProfileCompleteness({
    hasAvatar: Boolean(account.avatar_url),
    bioLength: account.bio?.length ?? 0,
    portfolioCount: own.photos.length,
    hasRate: (details?.hourlyRate ?? 0) > 0,
    cantonsCount: details?.cantons.length ?? 0,
    specialtiesCount: details?.specialties.length ?? 0,
    verificationStatus: own.verification,
  });
  const films = details?.disciplines.includes("video");
  const role = !films
    ? "rolePhotographer"
    : details?.disciplines.includes("photo")
      ? "rolePhotoVideo"
      : "roleVideographer";

  return (
    <>
      <CheckoutReturnMoment
        plan={plan.plan}
        active={plan.isActive && plan.source === "stripe"}
      />

      <Section space="top">
        <HeadRow align="end">
          <Title second={tPublic("ownView")}>{account.display_name}</Title>
          <Link href={`/photographers/${account.id}`} className={buttonClass("secondary", "lg")}>
            {t("viewPublic")}
          </Link>
        </HeadRow>
        <Jumps />
        <div id="profile.profile-portfolio" className="scroll-mt-6">
          <PhotoEditor initial={own.photos} name={account.display_name} />
        </div>
      </Section>

      {completeness.score < 100 ? (
        <Section>
          <OpenRows>
            <ProfileChecklist result={completeness} userId={account.id} />
          </OpenRows>
        </Section>
      ) : (
        // Draws nothing but still celebrates the step to 100.
        <ProfileChecklist result={completeness} userId={account.id} />
      )}

      <Section>
        <Part title={t("publicTitle")}>
          <PublicRows
            initial={{
              displayName: account.display_name,
              city: account.city ?? "",
              canton: account.canton ?? "",
              bio: account.bio ?? "",
            }}
            avatarUrl={avatarUrl}
            details={details}
            cover={own.cover}
            hasPhotos={own.photos.length > 0}
            verification={own.verification}
          />
        </Part>

        <Part title={t("freeTitle")}>
          <FreeDays today={own.today} blocked={own.blocked} booked={own.booked} />
        </Part>

        <OwnReviews reviews={own.reviews} />

        <Part id="account" title={t("account")}>
          <Facts>
            <EmailRow email={email} />
            <PasswordRow email={email} state={passwordState(user)} />
            <LanguageRow />
            <PlanRow plan={plan} subscription={own.subscription} />
            <OnFramlyRow
              role={tAuth(role)}
              since={account.created_at}
              numbers={[
                t("offersSent", { count: own.offersSent }),
                own.completed > 0 ? t("shootsDone", { count: own.completed }) : null,
              ]}
            />
          </Facts>
        </Part>

        <Part id="notifications" title={t("mailsTitle")}>
          <MailRows
            initial={{
              notifyBids: account.notify_bids,
              notifyShootUpdates: account.notify_shoot_updates,
              notifyMessages: account.notify_messages,
            }}
            rows={[
              {
                pref: "notifyShootUpdates",
                label: t("mailJobs"),
                hint: t(JOB_MAILS[plan.plan]),
              },
              { pref: "notifyMessages", label: t("mailMessages"), hint: t("mailMessagesHint") },
              { pref: "notifyBids", label: t("mailDecisions"), hint: t("mailDecisionsHint") },
            ]}
          />
        </Part>

        <DataPart account={account} contents={t("exportPhotographer")} />
      </Section>

      <LeaveRow isAdmin={account.is_admin} />
    </>
  );
}

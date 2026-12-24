import type { User } from "@supabase/supabase-js";
import { getTranslations } from "next-intl/server";
import { Facts } from "@/components/kit/rows";
import { Section, Title } from "@/components/kit/text";
import { ClientNameRow, EmailRow, LanguageRow, PasswordRow } from "./account-rows";
import { getClientNumbers } from "./data";
import { MailRows } from "./mail-rows";
import { Part } from "./part";
import { PortraitRow } from "./portrait-row";
import { DataPart, Jumps, LeaveRow, OnFramlyRow, passwordState, type OwnAccount } from "./shared";

export async function ClientAccount({
  user,
  account,
  avatarUrl,
}: {
  user: User;
  account: OwnAccount;
  avatarUrl: string | null;
}) {
  const [t, tAuth, numbers] = await Promise.all([
    getTranslations("profile"),
    getTranslations("auth"),
    getClientNumbers(account.id),
  ]);
  const email = user.email ?? "";

  return (
    <>
      <Section space="top">
        <Title second={email}>{account.display_name}</Title>
        <Jumps />
      </Section>

      <Section space="near">
        <Part id="account" title={t("account")}>
          <Facts>
            <PortraitRow name={account.display_name} url={avatarUrl} />
            <ClientNameRow
              initial={{
                displayName: account.display_name,
                city: account.city ?? "",
                canton: account.canton ?? "",
                bio: account.bio ?? "",
              }}
            />
            <EmailRow email={email} />
            <PasswordRow email={email} state={passwordState(user)} />
            <LanguageRow />
            <OnFramlyRow
              role={tAuth("roleClient")}
              since={account.created_at}
              numbers={[
                t("clientShoots", { count: numbers.shoots, booked: numbers.booked }),
                numbers.reviews > 0 ? t("clientReviews", { count: numbers.reviews }) : null,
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
              { pref: "notifyBids", label: t("mailOffers"), hint: t("mailOffersHint") },
              { pref: "notifyMessages", label: t("mailMessages"), hint: t("mailMessagesHint") },
              { pref: "notifyShootUpdates", label: t("mailShoots"), hint: t("mailShootsHint") },
            ]}
          />
        </Part>

        <DataPart account={account} contents={t("exportClient")} />
      </Section>

      <LeaveRow isAdmin={account.is_admin} />
    </>
  );
}

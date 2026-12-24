import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getProfile } from "@/lib/auth";
import { getConversations } from "@/lib/actions/messages";
import { ConversationList } from "@/components/conversation-list";
import { MessagesShell } from "@/components/messages-shell";
import { Section, Title } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function MessagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [conversations, profile, t] = await Promise.all([
    getConversations(),
    getProfile(),
    getTranslations("messages"),
  ]);

  if (conversations.length === 0) {
    const photographer = profile?.role === "photographer";
    return (
      <Section space="top">
        <Title>{t("title")}</Title>
        <EmptyState
          title={t("emptyTitle")}
          description={photographer ? t("emptyPhotographer") : t("emptyClient")}
          action={
            <Link
              href={photographer ? "/my-bids" : "/my-shoots"}
              className={buttonClass("primary", "lg")}
            >
              {photographer ? t("toMyBids") : t("toMyShoots")}
            </Link>
          }
        />
      </Section>
    );
  }

  return (
    <MessagesShell
      newestId={conversations[0].id}
      list={
        <>
          <Title>{t("title")}</Title>
          <ConversationList conversations={conversations} />
        </>
      }
    >
      {children}
    </MessagesShell>
  );
}

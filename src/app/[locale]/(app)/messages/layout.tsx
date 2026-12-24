import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getConversations } from "@/lib/actions/messages";
import { ConversationList } from "@/components/conversation-list";
import { MessagesShell } from "@/components/messages-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

export default async function MessagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [conversations, t] = await Promise.all([
    getConversations(),
    getTranslations("messages"),
  ]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pb-3 pt-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {t("title")}
        </h1>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain">
        {conversations.length === 0 ? (
          <div className="p-4">
            <EmptyState
              description={t("empty")}
            />
          </div>
        ) : (
          <ConversationList conversations={conversations} />
        )}
      </div>
    </div>
  );

  return <MessagesShell sidebar={sidebar}>{children}</MessagesShell>;
}

import type { Metadata } from "next";
import { getNotificationsPage, getUnreadNotificationCount } from "@/lib/actions/notifications";
import { NotificationsList } from "@/components/notifications-list";
import { Section } from "@/components/kit/text";
import { NOINDEX } from "@/lib/seo-indexing";

export const metadata: Metadata = { robots: NOINDEX };

export const dynamic = "force-dynamic";

/**
 * Everything the bell stands for. Auth is inherited from the (app) layout's
 * getProfile() gate, like /messages.
 */
export default async function NotificationsPage() {
  const openedAt = new Date().toISOString();
  const [{ items, hasMore }, unread] = await Promise.all([
    getNotificationsPage({ offset: 0 }),
    getUnreadNotificationCount(),
  ]);

  return (
    <Section space="top">
      <NotificationsList latest={items} hasMore={hasMore} unread={unread} openedAt={openedAt} />
    </Section>
  );
}

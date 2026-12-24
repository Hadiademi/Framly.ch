"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Section } from "@/components/kit/text";
import s from "./messages.module.css";

/**
 * The two halves of the inbox. Wide screens always show both, so there
 * /messages leads on to the newest conversation; a phone shows the list on
 * /messages and the conversation on /messages/[id].
 */
export function MessagesShell({
  list,
  newestId,
  children,
}: {
  list: ReactNode;
  newestId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const open = usePathname() !== "/messages";

  useEffect(() => {
    if (!open && window.matchMedia("(min-width: 1000px)").matches)
      router.replace(`/messages/${newestId}`, { scroll: false });
  }, [open, newestId, router]);

  return (
    <Section space="none">
      <div className={s.inbox} data-open={open || undefined}>
        <div className={s.list}>{list}</div>
        <div className={s.pane}>{children}</div>
      </div>
    </Section>
  );
}

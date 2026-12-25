"use client";

import { useTransition } from "react";
import { useRouter } from "@/i18n/navigation";

/**
 * Leads on after something was saved. `going` is true until the next page is
 * there, so the button that was pressed stays busy: the old page keeps
 * standing until then.
 */
export function useGo() {
  const router = useRouter();
  const [going, start] = useTransition();
  const go = (href: string) =>
    start(() => {
      router.push(href);
      router.refresh();
    });
  return { go, going };
}

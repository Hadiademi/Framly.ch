"use client";

import type { ReactNode } from "react";

/**
 * Around links that lead to a row of this same page. next/link changes the
 * address without the browser's `hashchange`, which the rows wait for.
 */
export function OpenRows({ children }: { children: ReactNode }) {
  return (
    <div
      role="presentation"
      onClick={(e) => {
        const link = (e.target as Element).closest("a");
        if (!link?.hash) return;
        window.dispatchEvent(new HashChangeEvent("hashchange", { newURL: link.href }));
      }}
    >
      {children}
    </div>
  );
}

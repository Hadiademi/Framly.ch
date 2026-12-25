"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useLinkStatus } from "next/link";
import { Link as IntlLink } from "@/i18n/next-intl-navigation";

/**
 * A link inside the app. The page it leads to replaces this one in a single
 * step, without a skeleton in between (React would keep that standing for
 * 300 ms, longer than most of our pages take). Until then the link itself
 * carries `data-pending`: a tab becomes the open one right away, any other
 * link steps back once it takes a moment (globals.css, shell.module.css).
 */
export function Link({ children, ...props }: ComponentProps<typeof IntlLink>) {
  const [pending, setPending] = useState(false);
  return (
    <IntlLink {...props} data-pending={pending || undefined}>
      {children}
      <Watch onChange={setPending} />
    </IntlLink>
  );
}

/** The status is only known below the link. */
function Watch({ onChange }: { onChange: (pending: boolean) => void }) {
  const { pending } = useLinkStatus();
  useEffect(() => onChange(pending), [pending, onChange]);
  return null;
}

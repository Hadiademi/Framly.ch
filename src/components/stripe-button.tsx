"use client";

import { useState, useTransition, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { linkClass } from "@/components/kit/text";
import { errorKey } from "@/lib/error-messages";

type Session = { ok: true; url: string } | { ok: false; error: string };

/**
 * Leads to a page of Stripe's (checkout or customer portal), whose address a
 * server action asks for first. What went wrong stands right below it.
 */
export function StripeButton({
  open,
  link = false,
  variant,
  size,
  children,
}: {
  open: () => Promise<Session>;
  /** Looks like a text link. */
  link?: boolean;
  children: React.ReactNode;
} & Pick<ComponentProps<typeof Button>, "variant" | "size">) {
  const tErr = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function go() {
    setError(null);
    startTransition(async () => {
      const res = await open();
      if (res.ok) window.location.assign(res.url);
      else setError(tErr(errorKey(res.error)));
    });
  }

  return (
    <>
      {link ? (
        <button type="button" className={linkClass} onClick={go} disabled={pending}>
          {children}
        </button>
      ) : (
        <Button variant={variant} size={size} onClick={go} pending={pending}>
          {children}
        </Button>
      )}
      {error ? (
        <p role="alert" className="pt-2 text-accent">
          {error}
        </p>
      ) : null}
    </>
  );
}

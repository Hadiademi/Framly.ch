"use client";

import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import { linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth";

export function SignOut() {
  return (
    <form action={logoutAction} className="max-lg:w-full">
      <SignOutButton />
    </form>
  );
}

/** The same as a word among others. */
export function SignOutLink() {
  const t = useTranslations("nav");
  return (
    <form action={logoutAction}>
      <button type="submit" className={linkClass} data-testid="sign-out-link">
        {t("signOut")}
      </button>
    </form>
  );
}

function SignOutButton() {
  const t = useTranslations("nav");
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" size="lg" pending={pending} data-testid="sign-out">
      {t("signOut")}
    </Button>
  );
}

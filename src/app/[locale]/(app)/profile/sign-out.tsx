"use client";

import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth";

export function SignOut() {
  return (
    <form action={logoutAction} className="max-lg:w-full">
      <SignOutButton />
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

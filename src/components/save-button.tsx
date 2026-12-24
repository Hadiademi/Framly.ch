"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { toggleFavorite } from "@/lib/actions/favorites";

export function SaveButton({
  photographerId,
  initialSaved,
}: {
  photographerId: string;
  initialSaved: boolean;
}) {
  const t = useTranslations("publicProfile");
  const tErr = useTranslations("errors");
  const { toast } = useToast();
  const [saved, setSaved] = useState(initialSaved);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    // Shown at once; taken back, with a word about it, when it did not work.
    const next = !saved;
    setSaved(next);
    startTransition(async () => {
      const res = await toggleFavorite(photographerId);
      setSaved(res.ok ? res.favorited : !next);
      if (!res.ok) toast(tErr("generic"), { variant: "error" });
    });
  }

  return (
    <Button
      variant="secondary"
      size="lg"
      data-testid="save-photographer"
      aria-pressed={saved}
      disabled={isPending}
      // As wide with either word, so the button beside it stays where it is.
      className="lg:min-w-36"
      onClick={toggle}
    >
      {saved ? t("saved") : t("save")}
    </Button>
  );
}

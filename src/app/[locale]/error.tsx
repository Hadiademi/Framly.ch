"use client";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { leadClass, Section, Title } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { reportClientError } from "@/lib/actions/observability";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("states");

  useEffect(() => {
    void reportClientError({
      message: error.message,
      stack: error.stack,
      digest: error.digest,
      source: "boundary:locale",
    });
  }, [error]);
  return (
    <Section space="gap" role="alert">
      <Title>{t("errorTitle")}</Title>
      <p className={`${leadClass} pb-9 pt-6 text-mute`}>{t("errorBody")}</p>
      <Button size="lg" onClick={reset}>
        {t("errorRetry")}
      </Button>
    </Section>
  );
}

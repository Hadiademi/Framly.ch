import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CONTACT_EMAIL } from "@/lib/contact";
import { ReadingPage, ReadingPart } from "@/components/kit/reading";
import { buildAlternates } from "@/lib/seo";

const PARTS = [
  "dsData",
  "dsPurpose",
  "dsProcessor",
  "dsSubprocessors",
  "dsRetention",
  "dsCookies",
  "dsRights",
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  return { title: t("datenschutzTitle"), alternates: buildAlternates(locale, "/datenschutz") };
}

export default async function DatenschutzPage() {
  const t = await getTranslations("legal");

  return (
    <ReadingPage title={t("datenschutzTitle")} intro={t("dsIntro")} note={t("dsUpdated")}>
      {PARTS.map((part) => (
        <ReadingPart key={part} title={t(`${part}Title`)}>
          {t(part)}
        </ReadingPart>
      ))}
      <ReadingPart title={t("dsContactTitle")}>
        {t("dsContactPlaceholder", { email: CONTACT_EMAIL })}
      </ReadingPart>
    </ReadingPage>
  );
}

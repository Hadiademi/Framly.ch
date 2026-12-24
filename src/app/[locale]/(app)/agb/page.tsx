import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReadingPage, ReadingPart } from "@/components/kit/reading";
import { buildAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  return { title: t("agbTitle"), alternates: buildAlternates(locale, "/agb") };
}

const SECTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

export default async function AgbPage() {
  const t = await getTranslations("legal");

  return (
    <ReadingPage
      title={t("agbTitle")}
      intro={t("agbIntro")}
      note={t("agbVersionNote")}
    >
      {SECTIONS.map((n) => (
        <ReadingPart key={n} title={t(`agbS${n}T`)}>
          {t(`agbS${n}B`)}
        </ReadingPart>
      ))}
    </ReadingPage>
  );
}

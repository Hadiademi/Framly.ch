import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CONTACT_EMAIL } from "@/lib/contact";
import { ReadingPage, ReadingPart } from "@/components/kit/reading";
import { linkClass } from "@/components/kit/text";
import { buildAlternates } from "@/lib/seo";

const PHONE_DISPLAY = "079 338 75 33";
const PHONE_TEL = "+41793387533";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  return { title: t("impressumTitle"), alternates: buildAlternates(locale, "/impressum") };
}

export default async function ImpressumPage() {
  const t = await getTranslations("legal");

  return (
    <ReadingPage title={t("impressumTitle")} intro={t("impressumIntro")}>
      <ReadingPart title={t("impressumOperator")}>
        <p className="whitespace-pre-line">{t("impressumOperatorBody")}</p>
      </ReadingPart>
      <ReadingPart title={t("impressumContact")}>
        <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
          {CONTACT_EMAIL}
        </a>
        <br />
        <a href={`tel:${PHONE_TEL}`} className={linkClass}>
          {PHONE_DISPLAY}
        </a>
      </ReadingPart>
    </ReadingPage>
  );
}

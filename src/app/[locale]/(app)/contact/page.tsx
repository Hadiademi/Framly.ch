import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { leadClass, Section, TextLink, Title } from "@/components/kit/text";
import { CONTACT_EMAIL } from "@/lib/contact";
import { buildAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const [t, tMeta] = await Promise.all([
    getTranslations({ locale, namespace: "contact" }),
    getTranslations({ locale, namespace: "meta" }),
  ]);
  return {
    title: t("title"),
    description: tMeta("contactDescription"),
    alternates: buildAlternates(locale, "/contact"),
  };
}

/**
 * Public contact surface. Before this page the only contact affordance on
 * the whole platform was the address inside the Impressum — a serious
 * marketplace needs a "how do I reach a human" answer one click away.
 */
export default async function ContactPage() {
  const t = await getTranslations("contact");

  return (
    <Section space="top">
      <Title>{t("title")}</Title>
      <p className={`${leadClass} pb-10 pt-8`}>{t("intro")}</p>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="text-[clamp(26px,3.3vw,56px)] font-medium tracking-[-0.03em] underline decoration-2 underline-offset-[0.18em] hover:text-accent"
      >
        {CONTACT_EMAIL}
      </a>
      <p className="pb-10 pt-6 text-mute">{t("responseNote")}</p>
      <TextLink href="/impressum">{t("legalNote")}</TextLink>
    </Section>
  );
}

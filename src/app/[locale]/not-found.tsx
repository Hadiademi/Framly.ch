import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundContent } from "@/components/not-found-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: await getLocale(), namespace: "states" });
  // The heading copy is a sentence ("Seite nicht gefunden."); a title has no full stop.
  return { title: t("notFoundTitle").replace(/\.$/, "") };
}

export default function NotFound() {
  return (
    <main className="min-h-dvh text-[17px] leading-[1.45]">
      <NotFoundContent />
    </main>
  );
}

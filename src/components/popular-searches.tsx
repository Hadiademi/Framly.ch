import { getTranslations } from "next-intl/server";
import { Heading, Section, TextLink } from "@/components/kit/text";
import { cantonLocative } from "@/lib/canton-names";
import type { CantonTypeCombo } from "@/lib/photographer-landing-combos";

/**
 * Links to the canton x shoot type pages with the most photographers (see
 * `photographers/[id]/[type]/page.tsx`), so that crawlers and visitors find
 * them without the sitemap.
 */
export async function PopularSearches({
  combos,
  locale,
  limit = 9,
}: {
  combos: CantonTypeCombo[];
  locale: string;
  limit?: number;
}) {
  if (combos.length === 0) return null;

  const t = await getTranslations("directory");
  const tSeo = await getTranslations("landingSeo");
  const top = [...combos].sort((a, b) => b.count - a.count).slice(0, limit);

  return (
    <Section>
      <Heading className="pb-4">{t("popularSearches")}</Heading>
      <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {top.map(({ canton, type }) => (
          <li key={`${canton}-${type}`}>
            <TextLink href={`/photographers/${canton}/${type}`}>
              {tSeo(`h1.${type}`, { inCanton: cantonLocative(canton, locale) })}
            </TextLink>
          </li>
        ))}
      </ul>
    </Section>
  );
}

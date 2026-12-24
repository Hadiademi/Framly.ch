import { MIDDLE, SwissMap } from "@/components/kit/map";
import { Rows } from "@/components/kit/rows";
import { Section, Title } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";
import { getTranslations } from "next-intl/server";
import s from "./shoots.module.css";

/** The page with its lights still off. */
export default async function ShootsLoading() {
  const t = await getTranslations("browse");
  return (
    <div data-night="page" aria-busy="true">
      <Section space="none">
        <div className={s.search}>
          <div className={s.intro}>
            <Title>{t("title")}</Title>
            <Skeleton className="mt-7 h-8 w-4/5" />
          </div>
          <SwissMap focus={MIDDLE} label={t("map")} />
        </div>
      </Section>
      <Section space="none" className="pt-[18px] lg:pt-9">
        <Rows>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={s.row}>
              <Skeleton className="h-8 w-3/5" />
              <Skeleton className="h-5 w-2/5" />
              <Skeleton className="h-5 w-3/5" />
              <Skeleton className="h-5 w-full" />
            </div>
          ))}
        </Rows>
      </Section>
    </div>
  );
}

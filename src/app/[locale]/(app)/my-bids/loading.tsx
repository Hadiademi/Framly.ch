import { getTranslations } from "next-intl/server";
import { Row, Rows } from "@/components/kit/rows";
import { Section, Title } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";

/** Title and rows where the real ones will stand. */
export default async function MyBidsLoading() {
  const t = await getTranslations("myBids");
  return (
    <div aria-busy="true">
      <Section space="top">
        <Title second={<Skeleton className="mt-2 h-[0.9em] w-[min(12em,90%)]" />}>
          {t("title")}
        </Title>
      </Section>
      <Section space="near">
        <Skeleton className="mb-[22px] h-11 w-64 max-w-full" />
        <Rows>
          {Array.from({ length: 4 }, (_, i) => (
            <Row
              key={i}
              picture={<Skeleton className="h-full w-full" />}
              title={<Skeleton className="h-8 w-3/5" />}
              end={<Skeleton className="h-8 w-28" />}
            >
              <Skeleton className="h-5 w-2/5" />
            </Row>
          ))}
        </Rows>
      </Section>
    </div>
  );
}

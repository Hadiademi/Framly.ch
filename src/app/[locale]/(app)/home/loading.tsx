import { Section } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";
import { ByRole } from "@/components/viewer-role";

/** Photographers start at night, clients by day; nobody should see it switch. */
export default function HomeLoading() {
  return (
    <ByRole
      client={<TitleLines />}
      others={
        <div data-night="top">
          <TitleLines />
        </div>
      }
    />
  );
}

function TitleLines() {
  return (
    <Section space="top" className="min-h-[600px]" aria-hidden="true">
      <Skeleton className="h-[44px] w-[min(400px,80%)] lg:h-[66px]" />
      <Skeleton className="mt-3 h-[44px] w-[min(300px,60%)] lg:h-[66px]" />
    </Section>
  );
}

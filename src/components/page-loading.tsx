import { Section } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";

/** While a page loads: where its title and first rows will stand. */
export function PageLoading() {
  return (
    <Section space="top" aria-hidden="true" className="min-h-[70vh]">
      <Skeleton className="h-[1em] w-[min(9em,90%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="mt-3 h-[1em] w-[min(6em,60%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="mt-16 h-[180px] w-full" />
    </Section>
  );
}

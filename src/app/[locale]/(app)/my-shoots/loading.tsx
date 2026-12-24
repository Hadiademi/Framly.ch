import { Rows } from "@/components/kit/rows";
import { Section } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";

/** Skeleton of the client's shoots: the title, then a few rows. */
export default function MyShootsLoading() {
  return (
    <Section space="top" aria-hidden="true">
      <Skeleton className="h-[1em] w-[min(7em,80%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="mb-16 mt-2 h-[1em] w-[min(8em,90%)] text-[clamp(42px,4.5vw,76px)]" />
      <Rows>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4 py-5 lg:gap-8">
            <Skeleton className="h-[104px] w-[104px] shrink-0 lg:h-[132px] lg:w-[200px]" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-7 w-2/5" />
              <Skeleton className="mt-3 h-5 w-3/5" />
            </div>
          </div>
        ))}
      </Rows>
    </Section>
  );
}

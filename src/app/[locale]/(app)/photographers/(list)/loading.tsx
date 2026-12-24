import { Section } from "@/components/kit/text";
import { PhotoWallSkeleton, Skeleton } from "@/components/ui/skeleton";

/** Skeleton of the directory: heading and sentence, then the first photos. */
export default function PhotographersLoading() {
  return (
    <div aria-hidden="true">
      <Section space="top" className="lg:min-h-[480px]">
        <Skeleton className="h-[1em] w-[min(9em,90%)] text-[clamp(42px,4.5vw,76px)]" />
        <Skeleton className="mt-3 h-[1em] w-[min(6em,60%)] text-[clamp(42px,4.5vw,76px)]" />
        <Skeleton className="mt-8 h-8 w-[min(420px,90%)]" />
      </Section>
      <Section space="near">
        <PhotoWallSkeleton />
      </Section>
    </div>
  );
}

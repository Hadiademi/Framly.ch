import { Section } from "@/components/kit/text";
import { PhotoWallSkeleton, Skeleton } from "@/components/ui/skeleton";

/** Skeleton of a photographer's page: the name, then the first photos. */
export default function PhotographerLoading() {
  return (
    <Section space="top" aria-hidden="true">
      <Skeleton className="h-[1em] w-[min(9em,90%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="mb-12 mt-3 h-[1em] w-[min(7em,70%)] text-[clamp(42px,4.5vw,76px)]" />
      <PhotoWallSkeleton />
    </Section>
  );
}

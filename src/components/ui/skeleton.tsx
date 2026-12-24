/** Low-contrast pulsing placeholder. Reserve the real element's footprint to
 *  avoid layout shift while data loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`motion-safe:animate-pulse bg-chip ${className}`} />;
}

/** The first line of a PhotoWall: photos of different shapes, equally high. */
export function PhotoWallSkeleton() {
  return (
    <div className="flex gap-3.5 lg:gap-6">
      <Skeleton className="h-[230px] flex-[3] lg:h-[420px]" />
      <Skeleton className="h-[230px] flex-[2] lg:h-[420px]" />
      <Skeleton className="h-[420px] flex-[4] max-lg:hidden" />
    </div>
  );
}

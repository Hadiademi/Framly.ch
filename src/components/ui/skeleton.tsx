/** Low-contrast pulsing placeholder. Reserve the real element's footprint to
 *  avoid layout shift while data loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`motion-safe:animate-pulse bg-chip ${className}`} />;
}

/** Brand wordmark: "Framly" with a red period. Size and weight come from around it. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-semibold tracking-[-0.035em] ${className}`}>
      Framly<span className="text-accent">.</span>
    </span>
  );
}

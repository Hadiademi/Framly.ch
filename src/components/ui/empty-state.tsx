import type { ReactNode } from "react";

/** Nothing here yet: what this place is for and what to do next. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex max-w-[34em] flex-col items-start gap-3 py-10">
      {title ? (
        <h3 className="text-[clamp(24px,2vw,32px)] font-medium leading-[1.15] tracking-[-0.025em]">
          {title}
        </h3>
      ) : null}
      {description ? <p className="text-mute">{description}</p> : null}
      {action ? <div className="pt-3">{action}</div> : null}
    </div>
  );
}

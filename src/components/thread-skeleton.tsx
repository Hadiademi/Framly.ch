import { Skeleton } from "@/components/ui/skeleton";
import s from "./messages.module.css";

/** While a conversation loads: its head, two messages and the line to write on. */
export function ThreadSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-1 flex-col">
      <div className={s.phoneBar}>
        <Skeleton className="my-3 h-5 w-36" />
      </div>
      <div className={s.about}>
        <Skeleton className="h-[72px] lg:h-24" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-5 w-4/5" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3.5 py-6">
        <Skeleton className="h-[50px] w-3/5" />
        <Skeleton className="h-[50px] w-2/5 self-end" />
      </div>
      <Skeleton className="h-14 w-full" />
    </div>
  );
}

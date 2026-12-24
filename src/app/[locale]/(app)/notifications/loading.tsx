import { Section } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";
import s from "@/components/notifications.module.css";

export default function NotificationsLoading() {
  return (
    <Section space="top" aria-hidden="true">
      <div className={s.page}>
        <div>
          <Skeleton className="h-[1em] w-[min(5em,90%)] text-[clamp(42px,4.5vw,76px)]" />
          <Skeleton className="mt-3 h-[1em] w-[min(6em,90%)] text-[clamp(42px,4.5vw,76px)]" />
        </div>
        <div className="space-y-5 pt-14">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      </div>
    </Section>
  );
}

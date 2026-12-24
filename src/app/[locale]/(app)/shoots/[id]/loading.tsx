import { Section } from "@/components/kit/text";
import { Skeleton } from "@/components/ui/skeleton";
import { ByRole } from "@/components/viewer-role";
import offers from "./offers.module.css";
import s from "./shoot.module.css";

/** A client opens their own shoot by day, everybody else reads one by night. */
export default function ShootLoading() {
  return <ByRole client={<OwnShoot />} others={<Brief />} />;
}

function TitleLines() {
  return (
    <>
      <Skeleton className="h-[1em] w-[min(8em,90%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="mt-2 h-[1em] w-[min(6em,70%)] text-[clamp(42px,4.5vw,76px)]" />
    </>
  );
}

function OwnShoot() {
  return (
    <Section space="top" aria-hidden="true">
      <TitleLines />
      <div className={`${offers.offers} pt-12`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={offers.offer}>
            <Skeleton className={offers.photo} />
            <Skeleton className="mt-3 h-5 w-2/5" />
            <Skeleton className="mt-6 h-10 w-3/5" />
          </div>
        ))}
      </div>
    </Section>
  );
}

function Brief() {
  return (
    <div data-night="top" aria-hidden="true">
      <Section space="top">
        <div className={s.brief}>
          <div className={s.briefWords}>
            <TitleLines />
            <Skeleton className="mt-8 h-24 w-4/5" />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="mt-9 h-5 w-3/5" />
            ))}
          </div>
          <div className={s.briefRelief} />
        </div>
      </Section>
    </div>
  );
}

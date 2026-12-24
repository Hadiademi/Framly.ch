import type { ReactNode } from "react";
import { Heading } from "@/components/kit/text";
import s from "./profile.module.css";

/** One topic of the page: its name on the left, what belongs to it on the right. */
export function Part({
  id,
  title,
  second,
  children,
}: {
  id?: string;
  title: string;
  second?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div id={id} className={s.part}>
      <Heading second={second}>{title}</Heading>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

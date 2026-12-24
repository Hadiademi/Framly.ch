import type { ReactNode } from "react";
import { Section, Title } from "./text";
import s from "./kit.module.css";

/** A page to read (terms, privacy, imprint): title, a few lines, then parts. */
export function ReadingPage({
  title,
  intro,
  children,
  note,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
  /** When this text was last changed. */
  note?: ReactNode;
}) {
  return (
    <Section space="top">
      <Title>{title}</Title>
      <div className={`${s.lead} pb-12 pt-8`}>{intro}</div>
      <div className={s.parts}>{children}</div>
      {note ? <p className="pt-8 text-mute">{note}</p> : null}
    </Section>
  );
}

export function ReadingPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

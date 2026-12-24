import type { ReactNode } from "react";
import s from "./kit.module.css";

export type StepState = "done" | "now" | "next";

/** Where a shoot stands, as one line with the present in red. */
export function Steps({
  label,
  steps,
  testId,
}: {
  label: string;
  steps: readonly { key: string; text: ReactNode; state: StepState }[];
  testId?: string;
}) {
  return (
    <ol className={s.steps} aria-label={label} data-testid={testId}>
      {steps.map((step) => (
        <li
          key={step.key}
          data-state={step.state}
          aria-current={step.state === "now" ? "step" : undefined}
        >
          {step.text}
        </li>
      ))}
    </ol>
  );
}

/** A rating as five dots. `size` is the width of one, in px. */
export function RatingDots({
  value,
  label,
  size = 12,
}: {
  value: number;
  /** "4.5 von 5" */
  label: string;
  size?: number;
}) {
  const full = Math.round(value);
  return (
    <span
      role="img"
      aria-label={label}
      className={s.rating}
      style={{ "--dot": `${size}px` } as React.CSSProperties}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} data-on={i <= full} />
      ))}
    </span>
  );
}

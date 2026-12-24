"use client";

import { wordClass, wordsClass } from "@/components/kit/choice";

type Option = { value: string; label: string };

/** Words to choose any number of: the chosen ones are black, with a red dot. */
export function ChipMultiSelect({
  options,
  value,
  onChange,
  label,
  large = false,
  "data-testid": testId,
}: {
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  /** What is being chosen, when no visible label says it. */
  label?: string;
  /** The page's main question: one big word per line. */
  large?: boolean;
  "data-testid"?: string;
}) {
  const toggle = (v: string) =>
    onChange(
      value.includes(v) ? value.filter((x) => x !== v) : [...value, v]
    );

  return (
    <div
      role={label ? "group" : undefined}
      aria-label={label}
      className={large ? wordsClass : "flex flex-wrap gap-x-4"}
      data-testid={testId}
    >
      {options.map((o) => {
        const sel = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => toggle(o.value)}
            data-selected={sel}
            aria-pressed={sel}
            className={
              large
                ? wordClass
                : "group min-h-11 text-left text-[22px] font-medium leading-[1.2] tracking-[-0.02em] text-quiet transition-colors hover:text-ink aria-pressed:text-ink"
            }
          >
            {o.label}
            <span
              aria-hidden="true"
              className={large ? undefined : "text-transparent group-aria-pressed:text-accent"}
            >
              .
            </span>
          </button>
        );
      })}
    </div>
  );
}

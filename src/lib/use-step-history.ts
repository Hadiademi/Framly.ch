"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/** Stands in `history.state` beside what Next keeps there. */
type Entry = {
  formStep?: number;
  /** How many entries right before this one are earlier steps. */
  formDepth?: number;
} | null;

const entry = () => window.history.state as Entry;

function stamp(how: "pushState" | "replaceState", formStep: number, formDepth: number) {
  window.history[how]({ ...window.history.state, formStep, formDepth }, "");
}

/**
 * Makes each step of a form an entry in the browser's history, so that Back
 * (a swipe, on phones) leads to the step before instead of out of the form.
 */
export function useStepHistory({
  show,
  furthest,
}: {
  show: (step: number) => void;
  /** The last step that what is filled in so far leads to. */
  furthest: () => number;
}) {
  // Going back in the history takes a moment; a second click must not go twice.
  const moving = useRef(false);

  const arrive = useEffectEvent((event: PopStateEvent) => {
    moving.current = false;
    const step = (event.state as Entry)?.formStep;
    if (step === undefined) return;
    // Left over from an order that is online or was started over: nothing to
    // see there, on to the entry before it.
    if (step > furthest()) window.history.back();
    else show(step);
  });
  useEffect(() => {
    const listener = (event: PopStateEvent) => arrive(event);
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, []);

  return {
    /** The form stands at `step` without having been led there. */
    startAt(step: number) {
      if (entry()?.formStep !== step) stamp("replaceState", step, 0);
    },
    go(from: number, to: number) {
      if (moving.current) return;
      if (to === from) return show(to);
      const depth = entry()?.formDepth ?? 0;
      if (to > from) {
        stamp("replaceState", from, depth);
        stamp("pushState", to, depth + 1);
      } else if (depth >= from - to) {
        moving.current = true;
        window.history.go(to - from);
        return;
      } else {
        stamp("replaceState", to, 0);
      }
      show(to);
    },
  };
}

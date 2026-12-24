"use client";

import { useId, useRef, useState } from "react";
import { searchPlaces, type Place, type PlacesFile } from "@/lib/swiss-places";

/** Loaded on first use: 190 KB that most visitors never need. */
export function loadPlaces(): Promise<PlacesFile> {
  return import("@/lib/swiss-places/places.json").then(
    (file) => file.default as unknown as PlacesFile
  );
}

/**
 * A field for a postcode or a place with the matches below it while typing
 * (combobox pattern). Gives the props; the look is up to the component.
 */
export function usePlaceSearch({
  shown,
  onPick,
  onLeave,
}: {
  /** What stands in the field while nobody types. */
  shown: string;
  onPick: (place: Place) => void;
  /** The field was left with this typed, but nothing chosen. */
  onLeave?: (typed: string) => void;
}) {
  const id = useId();
  const [places, setPlaces] = useState<PlacesFile | null>(null);
  const requested = useRef(false);
  // null: not typing, the field shows the chosen place.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const matches = places && query !== null ? searchPlaces(places, query) : [];
  const open = matches.length > 0;

  function load() {
    if (requested.current) return;
    requested.current = true;
    loadPlaces().then(setPlaces, () => {
      // Offline for a moment: the next focus or key tries again.
      requested.current = false;
    });
  }

  function pick(next: Place) {
    onPick(next);
    setQuery(null);
  }

  function leave() {
    if (query !== null) onLeave?.(query);
    setQuery(null);
  }

  return {
    matches,
    open,
    hintId: `${id}-hint`,
    inputProps: {
      type: "text",
      role: "combobox",
      "aria-describedby": `${id}-hint`,
      "aria-autocomplete": "list",
      "aria-expanded": open,
      "aria-controls": `${id}-list`,
      "aria-activedescendant": open ? `${id}-${active}` : undefined,
      autoComplete: "off",
      spellCheck: false,
      enterKeyHint: "search",
      value: query ?? shown,
      onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
        load();
        e.target.select();
      },
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        load();
        setQuery(e.target.value);
        setActive(0);
      },
      onBlur: leave,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Escape") setQuery(null);
        if (e.key === "Enter" && !open && query !== null && onLeave) {
          // Nothing to choose from: the form must not go on with the old place.
          e.preventDefault();
          leave();
        }
        if (!open) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const step = e.key === "ArrowDown" ? 1 : matches.length - 1;
          setActive((active + step) % matches.length);
        } else if (e.key === "Enter") {
          e.preventDefault();
          pick(matches[active]);
        }
      },
    },
    listProps: { id: `${id}-list`, role: "listbox", hidden: !open },
    optionProps: (i: number) => ({
      id: `${id}-${i}`,
      role: "option",
      "aria-selected": i === active,
      // Keeps the focus in the field, or its blur would close the list first.
      onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
      onClick: () => pick(matches[i]),
    }),
  } as const;
}

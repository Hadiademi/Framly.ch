"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { searchPlaces, type Place, type PlacesFile } from "@/lib/swiss-places";
import s from "./landing.module.css";

/** Loaded on first use: 190 KB that most visitors never need. */
function loadPlaces(): Promise<PlacesFile> {
  return import("@/lib/swiss-places/places.json").then(
    (file) => file.default as unknown as PlacesFile
  );
}

/** Postcode or place, with the matches below while typing. */
export function PlaceSearch({
  place,
  labelledBy,
  onPick,
}: {
  place: Place;
  labelledBy: string;
  onPick: (place: Place) => void;
}) {
  const t = useTranslations("landing");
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

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") setQuery(null);
    if (!open) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : matches.length - 1;
      setActive((active + step) % matches.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(matches[active]);
    }
  }

  return (
    <div className={s.search}>
      <input
        type="text"
        role="combobox"
        className={s.placeInput}
        data-testid="landing-place"
        aria-labelledby={labelledBy}
        aria-describedby={`${id}-hint`}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={t("placePlaceholder")}
        value={query ?? place.name}
        onFocus={(e) => {
          load();
          e.target.select();
        }}
        onChange={(e) => {
          load();
          setQuery(e.target.value);
          setActive(0);
        }}
        onBlur={() => setQuery(null)}
        onKeyDown={onKeyDown}
      />
      <span id={`${id}-hint`} className="sr-only">
        {t("placeHint")}
      </span>
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label={t("placeResults")}
        className={s.matches}
        hidden={!open}
      >
        {matches.map((m, i) => (
          // The keyboard side of the options is on the input (combobox pattern).
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <li
            key={`${m.postcode}-${m.name}-${m.canton}`}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            className={s.match}
            // Keeps the focus in the field, or its blur would close the list first.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(m)}
          >
            <span className={s.matchCode}>{m.postcode}</span>
            <span className={s.matchName}>{m.name}</span>
            <span className={s.matchCode}>{m.canton}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

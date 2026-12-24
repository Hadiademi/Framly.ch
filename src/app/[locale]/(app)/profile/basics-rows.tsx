"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Field, TextField } from "@/components/kit/field";
import { CantonField, PlaceField } from "@/components/kit/place-field";
import { updateProfileBasics } from "@/lib/actions/profile";
import { cantonName } from "@/lib/canton-names";
import { readTyped } from "@/lib/swiss-places";
import { loadPlaces } from "@/lib/use-place-search";
import type { CANTONS } from "@/lib/validation/photographer";
import { EditForm, EditRow, useInTurn, useSave, type Saved } from "./edit-row";

/** Saved together: what one row does not change goes along as it is. */
export type Basics = { displayName: string; city: string; canton: Canton | ""; bio: string };
type Canton = (typeof CANTONS)[number];

const NAME_MAX = 80;
const BIO_MAX = 2000;

export function useBasics(initial: Basics) {
  const [basics, setBasics] = useState(initial);
  const inTurn = useInTurn();
  // The record is saved as a whole, so a second row waits for the first and
  // takes what that one saved along.
  const saved = useRef(initial);
  const saveBasics = (change: Partial<Basics>) =>
    inTurn(async (): Promise<Saved> => {
      const next = { ...saved.current, ...change };
      const result = await updateProfileBasics(next);
      if (result.ok) {
        saved.current = next;
        setBasics(next);
      }
      return result;
    });
  return [basics, saveBasics] as const;
}

type Props = {
  basics: Basics;
  saveBasics: (change: Partial<Basics>) => Promise<Saved>;
};

export function NameRow({ basics, saveBasics, label }: Props & { label: string }) {
  const t = useTranslations("profile");
  return (
    <EditRow label={t("name")} value={basics.displayName} testId="basics-name-edit">
      {(close) => (
        <NameForm basics={basics} saveBasics={saveBasics} label={label} close={close} />
      )}
    </EditRow>
  );
}

function NameForm({
  basics,
  saveBasics,
  label,
  close,
}: Props & { label: string; close: () => void }) {
  const t = useTranslations("profile");
  const [name, setName] = useState(basics.displayName);
  const [missing, setMissing] = useState(false);
  const { save, pending, error } = useSave(close);

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="basics-save"
      onCancel={close}
      onSubmit={() => {
        const displayName = name.trim();
        if (!displayName) setMissing(true);
        else save(() => saveBasics({ displayName }));
      }}
    >
      <Field
        id="basics-name"
        data-testid="basics-name"
        label={label}
        value={name}
        maxLength={NAME_MAX}
        autoComplete="name"
        error={missing ? t("needName") : undefined}
        onChange={(e) => {
          setName(e.target.value);
          setMissing(false);
        }}
      />
    </EditForm>
  );
}

export function PlaceRow({ basics, saveBasics }: Props) {
  const t = useTranslations("profile");
  const locale = useLocale();
  const { city, canton } = basics;
  // "Zürich, Zürich" says it once.
  const parts = [...new Set([city, canton && cantonName(canton, locale)])].filter(Boolean);
  return (
    <EditRow
      label={t("place")}
      value={parts.join(", ") || t("placeNone")}
      testId="basics-place-edit"
    >
      {(close) => <PlaceForm basics={basics} saveBasics={saveBasics} close={close} />}
    </EditRow>
  );
}

function PlaceForm({ basics, saveBasics, close }: Props & { close: () => void }) {
  const t = useTranslations("kit");
  const [place, setPlace] = useState({ city: basics.city, canton: basics.canton });
  // Typed, but nothing chosen from the list yet.
  const typed = useRef<string | null>(null);
  const [text, setText] = useState(basics.city);
  const [wrong, setWrong] = useState<"several" | "nothing" | null>(null);
  // Not in the directory: its canton is asked.
  const [own, setOwn] = useState(false);
  const [cantonMissing, setCantonMissing] = useState(false);
  const { save, pending, error } = useSave(close);

  function choose(city: string, canton: string) {
    const chosen = { city, canton: canton as Basics["canton"] };
    typed.current = null;
    setPlace(chosen);
    setText(city);
    setWrong(null);
    setOwn(false);
    setCantonMissing(false);
    return chosen;
  }

  async function submit() {
    // The Enter key sends the form from inside the field, before it was left.
    const field = document.activeElement;
    if (field instanceof HTMLInputElement) {
      field.blur();
      field.focus();
    }
    const left = typed.current?.trim();
    if (left === "") return save(() => saveBasics(choose("", "")));
    if (left === undefined) {
      if (own && !place.canton) return setCantonMissing(true);
      return save(() => saveBasics(place));
    }
    const read = readTyped(await loadPlaces().catch(() => null), left);
    if (read.is === "place") {
      const chosen = choose(read.place.name, read.place.canton);
      save(() => saveBasics(chosen));
    } else if (read.is === "own") {
      choose(read.name, "");
      setOwn(true);
    } else {
      setWrong(read.is);
    }
  }

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="basics-save"
      onCancel={close}
      onSubmit={() => void submit()}
    >
      <PlaceField
        form
        testId="basics-city"
        shown={text}
        onPick={(picked) => choose(picked.name, picked.canton)}
        onLeave={(left) => {
          setText(left);
          setWrong(null);
          setOwn(false);
          typed.current = left;
        }}
        error={wrong ? t(wrong === "several" ? "placeSeveral" : "placeUnknown") : undefined}
      />
      {own ? (
        <CantonField
          place={place.city}
          value={place.canton}
          testId="basics-canton"
          missing={cantonMissing}
          onPick={(canton) => {
            setPlace({ ...place, canton: canton as Basics["canton"] });
            setCantonMissing(false);
          }}
        />
      ) : null}
    </EditForm>
  );
}

export function BioRow({ basics, saveBasics }: Props) {
  const t = useTranslations("profile");
  return (
    <EditRow
      id="profile.basics-bio"
      label={t("bio")}
      value={
        basics.bio ? <span className="whitespace-pre-line">{basics.bio}</span> : t("bioNone")
      }
      testId="basics-bio-edit"
    >
      {(close) => <BioForm basics={basics} saveBasics={saveBasics} close={close} />}
    </EditRow>
  );
}

function BioForm({ basics, saveBasics, close }: Props & { close: () => void }) {
  const t = useTranslations("profile");
  const [bio, setBio] = useState(basics.bio);
  const { save, pending, error } = useSave(close);

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="basics-save"
      onCancel={close}
      onSubmit={() => save(() => saveBasics({ bio: bio.trim() }))}
    >
      <TextField
        id="basics-bio"
        data-testid="basics-bio"
        label={t("bioHint")}
        rows={6}
        maxLength={BIO_MAX}
        value={bio}
        onChange={(e) => setBio(e.target.value)}
      />
    </EditForm>
  );
}

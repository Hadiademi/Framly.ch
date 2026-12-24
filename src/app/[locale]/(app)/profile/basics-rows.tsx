"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Field, TextField } from "@/components/kit/field";
import { PlaceField } from "@/components/kit/place-field";
import { updateProfileBasics } from "@/lib/actions/profile";
import { cantonName } from "@/lib/canton-names";
import { placeAsTyped } from "@/lib/swiss-places";
import { loadPlaces } from "@/lib/use-place-search";
import type { CANTONS } from "@/lib/validation/photographer";
import { EditForm, EditRow, useSave, type Saved } from "./edit-row";

/** Saved together: what one row does not change goes along as it is. */
export type Basics = { displayName: string; city: string; canton: Canton | ""; bio: string };
type Canton = (typeof CANTONS)[number];

const NAME_MAX = 80;
const BIO_MAX = 2000;

export function useBasics(initial: Basics) {
  const [basics, setBasics] = useState(initial);
  async function saveBasics(change: Partial<Basics>): Promise<Saved> {
    const next = { ...basics, ...change };
    const result = await updateProfileBasics(next);
    if (result.ok) setBasics(next);
    return result;
  }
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
  const t = useTranslations("profile");
  const [place, setPlace] = useState({ city: basics.city, canton: basics.canton });
  // Typed, but nothing chosen from the list yet.
  const typed = useRef<string | null>(null);
  const [text, setText] = useState(basics.city);
  const [unknown, setUnknown] = useState(false);
  const { save, pending, error } = useSave(close);

  function choose(city: string, canton: string) {
    const chosen = { city, canton: canton as Basics["canton"] };
    typed.current = null;
    setPlace(chosen);
    setText(city);
    setUnknown(false);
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
    if (left === undefined) return save(() => saveBasics(place));
    if (left === "") return save(() => saveBasics(choose("", "")));
    const places = await loadPlaces().catch(() => null);
    const found = places && placeAsTyped(places, left);
    if (found) save(() => saveBasics(choose(found.name, found.canton)));
    else setUnknown(true);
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
          setUnknown(false);
          typed.current = left;
        }}
        error={unknown ? t("placeUnknown") : undefined}
      />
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

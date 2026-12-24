"use client";

import { useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChipMultiSelect } from "@/components/chip-multi-select";
import { Field, fieldLabelClass } from "@/components/kit/field";
import { Fact } from "@/components/kit/rows";
import { TextLink } from "@/components/kit/text";
import { rateText } from "@/components/kit/words";
import { LinksEditor, linkUrlInputId } from "@/components/links-editor";
import { ProfileLinkList } from "@/components/profile-links";
import { savePhotographerDetails } from "@/lib/actions/photographer";
import { cantonName, cantonOptions } from "@/lib/canton-names";
import { regionTag } from "@/lib/format";
import { toLinkPayload, type LinkRow, type ProfileLink } from "@/lib/links";
import {
  CANTONS,
  checkDetailsForm,
  DISCIPLINES,
  photographerDetailsSchema,
  SHOOT_TYPES,
} from "@/lib/validation/photographer";
import { EditForm, EditRow, useInTurn, useSave, type Saved } from "./edit-row";

/** Saved together: what one row does not change goes along as it is. */
export type Details = {
  disciplines: string[];
  specialties: string[];
  cantons: string[];
  hourlyRate: number | null;
  links: ProfileLink[];
};

const ID = {
  what: "profile.pro-specialties",
  where: "profile.pro-cantons",
  price: "profile.pro-rate",
} as const;

const toInput = ({ cantons, hourlyRate, links, ...lists }: Details) => ({
  ...lists,
  coverageCantons: cantons,
  hourlyRateChf: hourlyRate ?? undefined,
  links,
});

type FormProps = {
  details: Details;
  saveDetails: (change: Partial<Details>) => Promise<Saved>;
  close: () => void;
};

/** What a photographer offers: what, where, for how much, and where to see more. */
export function DetailsRows({ initial }: { initial: Details | null }) {
  const t = useTranslations("profile");
  const tKit = useTranslations("kit");
  const tShoot = useTranslations("shoot");
  const tPublic = useTranslations("publicProfile");
  const locale = useLocale();
  const [details, setDetails] = useState(initial);
  const saved = useRef(initial);
  const inTurn = useInTurn();

  // The three questions of the first setup are only saved together, so
  // without their answers the way leads there.
  if (!details?.disciplines.length || !details.specialties.length || !details.cantons.length) {
    const later = [
      { id: ID.what, label: t("what") },
      { id: ID.where, label: t("where") },
      { id: ID.price, label: t("price") },
      { id: undefined, label: t("links") },
    ];
    return later.map(({ id, label }) => (
      <Fact
        key={label}
        id={id}
        label={label}
        end={
          <TextLink href="/onboarding">
            {t("addDetails")}
            <span className="sr-only">: {label}</span>
          </TextLink>
        }
      >
        {t("notYet")}
      </Fact>
    ));
  }

  // Saved as a whole, like the basics: a second row waits for the first and
  // takes what that one saved along.
  const saveDetails = (change: Partial<Details>) =>
    inTurn(async (): Promise<Saved> => {
      const next = { ...(saved.current as Details), ...change };
      const result = await savePhotographerDetails(toInput(next));
      if (result.ok) {
        // Shown as it is stored: "@anna.foto" has become a whole address.
        saved.current = { ...next, links: photographerDetailsSchema.parse(toInput(next)).links };
        setDetails(saved.current);
      }
      return result;
    });

  const inWords = (list: string[]) =>
    new Intl.ListFormat(regionTag(locale), { type: "conjunction" }).format(
      // German nouns keep their capital.
      list.map((word, i) => (i === 0 || locale === "de" ? word : word.toLowerCase()))
    );
  const types = inWords(details.specialties.map((type) => tShoot(`types.${type}`)));
  const media = inWords(details.disciplines.map((d) => tShoot(`disciplines.${d}`)));
  const form = { details, saveDetails };

  return (
    <>
      <EditRow
        id={ID.what}
        label={t("what")}
        value={`${types}, ${locale === "de" ? media : media.toLowerCase()}`}
        testId="pro-details-what"
      >
        {(close) => <WhatForm {...form} close={close} />}
      </EditRow>
      <EditRow
        id={ID.where}
        label={t("where")}
        value={
          details.cantons.length === CANTONS.length
            ? tPublic("everywhere")
            : new Intl.ListFormat(regionTag(locale), { type: "conjunction" }).format(
                CANTONS.filter((c) => details.cantons.includes(c)).map((c) =>
                  cantonName(c, locale)
                )
              )
        }
        testId="pro-details-where"
      >
        {(close) => <WhereForm {...form} close={close} />}
      </EditRow>
      <EditRow
        id={ID.price}
        label={t("price")}
        value={rateText(tKit, details.hourlyRate) ?? t("priceNone")}
        testId="pro-details-price"
      >
        {(close) => <PriceForm {...form} close={close} />}
      </EditRow>
      <EditRow
        label={t("links")}
        value={
          details.links.length > 0 ? <ProfileLinkList links={details.links} /> : t("linksNone")
        }
        testId="pro-details-links-edit"
      >
        {(close) => <LinksForm {...form} close={close} />}
      </EditRow>
    </>
  );
}

function Question({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className={fieldLabelClass}>{label}</p>
      {children}
    </div>
  );
}

function WhatForm({ details, saveDetails, close }: FormProps) {
  const t = useTranslations("onboarding");
  const tShoot = useTranslations("shoot");
  const [specialties, setSpecialties] = useState(details.specialties);
  const [disciplines, setDisciplines] = useState(details.disciplines);
  const { save, pending, error, setError } = useSave(close);

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="pro-details-save"
      onCancel={close}
      onSubmit={() => {
        if (specialties.length === 0) setError(t("needSpecialty"));
        else if (disciplines.length === 0) setError(t("needDiscipline"));
        else save(() => saveDetails({ specialties, disciplines }));
      }}
    >
      <Question label={t("step.work.question")}>
        <ChipMultiSelect
          label={t("step.work.question")}
          options={SHOOT_TYPES.map((value) => ({ value, label: tShoot(`types.${value}`) }))}
          value={specialties}
          onChange={setSpecialties}
          data-testid="pro-details-specialties"
        />
      </Question>
      <Question label={t("disciplineQuestion")}>
        <ChipMultiSelect
          label={t("disciplineQuestion")}
          options={DISCIPLINES.map((value) => ({
            value,
            label: tShoot(`disciplines.${value}`),
          }))}
          value={disciplines}
          onChange={setDisciplines}
          data-testid="pro-details-disciplines"
        />
      </Question>
    </EditForm>
  );
}

function WhereForm({ details, saveDetails, close }: FormProps) {
  const t = useTranslations("onboarding");
  const locale = useLocale();
  const [cantons, setCantons] = useState(details.cantons);
  const { save, pending, error, setError } = useSave(close);

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="pro-details-save"
      onCancel={close}
      onSubmit={() => {
        if (cantons.length === 0) setError(t("needCanton"));
        else save(() => saveDetails({ cantons }));
      }}
    >
      <Question label={t("step.area.question")}>
        <ChipMultiSelect
          label={t("step.area.question")}
          options={cantonOptions(locale)}
          value={cantons}
          onChange={setCantons}
          data-testid="pro-details-cantons"
        />
      </Question>
    </EditForm>
  );
}

function PriceForm({ details, saveDetails, close }: FormProps) {
  const t = useTranslations("profile");
  const tErr = useTranslations("errors");
  const [rate, setRate] = useState(details.hourlyRate === null ? "" : String(details.hourlyRate));
  const [wrong, setWrong] = useState(false);
  const { save, pending, error } = useSave(close);

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="pro-details-save"
      onCancel={close}
      onSubmit={() => {
        const hourlyRate = rate.trim() ? Number(rate) : null;
        const check = checkDetailsForm(toInput({ ...details, hourlyRate }), []);
        if (!check.ok && check.hourlyRate) setWrong(true);
        else save(() => saveDetails({ hourlyRate }));
      }}
    >
      <Field
        id="pro-rate-input"
        data-testid="pro-details-rate"
        label={t("priceLabel")}
        hint={t("priceHint")}
        error={wrong ? tErr("invalid_rate") : undefined}
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        value={rate}
        onChange={(e) => {
          setRate(e.target.value);
          setWrong(false);
        }}
      />
    </EditForm>
  );
}

function LinksForm({ details, saveDetails, close }: FormProps) {
  const tErr = useTranslations("errors");
  const [rows, setRows] = useState<LinkRow[]>(
    details.links.map((link) => ({ label: link.label ?? "", url: link.url }))
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const { save, pending, error } = useSave(close);

  function submit() {
    const { payload: links, rowOf } = toLinkPayload(rows);
    const check = checkDetailsForm(toInput({ ...details, links }), rowOf);
    const wrong = check.ok ? [] : Object.entries(check.links);
    setErrors(Object.fromEntries(wrong.map(([row, code]) => [row, tErr(code)])));
    if (wrong.length > 0) {
      document.getElementById(linkUrlInputId("pro-details", Number(wrong[0][0])))?.focus();
      return;
    }
    save(() => saveDetails({ links }));
  }

  return (
    <EditForm
      pending={pending}
      error={error}
      testId="pro-details-save"
      onCancel={close}
      onSubmit={submit}
    >
      <LinksEditor
        rows={rows}
        errors={errors}
        idPrefix="pro-details"
        onChange={(next, changed) => {
          setRows(next);
          // Removing a row moves the others up, and the old numbers no longer fit.
          setErrors((before) =>
            changed === "all"
              ? {}
              : Object.fromEntries(
                  Object.entries(before).filter(([row]) => Number(row) !== changed)
                )
          );
        }}
      />
    </EditForm>
  );
}

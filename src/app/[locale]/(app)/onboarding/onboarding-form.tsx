"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { ChipMultiSelect } from "@/components/chip-multi-select";
import { Field, fieldLabelClass } from "@/components/kit/field";
import { MapDot, MIDDLE, SwissMap } from "@/components/kit/map";
import { Heading, linkClass, Section, Title } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import {
  savePhotographerDetails,
  addPortfolioImage,
  removePortfolioImage,
} from "@/lib/actions/photographer";
import {
  SHOOT_TYPES,
  DISCIPLINES,
  checkDetailsForm,
} from "@/lib/validation/photographer";
import { toLinkPayload, type LinkRow, type ProfileLink } from "@/lib/links";
import { LinksEditor, linkUrlInputId } from "@/components/links-editor";
import { downscaleImage } from "@/lib/image-downscale";
import { errorKey } from "@/lib/error-messages";
import { cantonOptions } from "@/lib/canton-names";
import { useMoment } from "@/components/ui/moment";
import { useToast } from "@/components/ui/toaster";
import type { Place } from "@/lib/swiss-places";
import s from "./onboarding.module.css";

type PortfolioItem = { id: string; url: string };

// Soft client-side cap mirroring the server limit; prevents obvious over-upload.
const MAX_PORTFOLIO = 20;

type InitialDetails = {
  specialties: string[];
  disciplines: string[];
  cantons: string[];
  hourlyRate: string;
  links: ProfileLink[];
  portfolio: PortfolioItem[];
};

/** What is asked, one after the other the first time, all at once later. */
const STEPS = ["work", "area", "more"] as const;
type Step = (typeof STEPS)[number];

export default function OnboardingForm({
  initial,
  isEdit,
  name,
  cantonPlaces,
}: {
  initial: InitialDetails;
  /** The details exist already and are only being changed. */
  isEdit: boolean;
  /** The first name, for the greeting. */
  name: string;
  /** Where each canton's dot sits on the map. */
  cantonPlaces: { canton: string; place: Place | null }[];
}) {
  const t = useTranslations("onboarding");
  const tShoot = useTranslations("shoot");
  const tErr = useTranslations("errors");
  const tKit = useTranslations("kit");
  const tWelcome = useTranslations("moments.welcome");
  const tToast = useTranslations("toast");
  const { celebrate } = useMoment();
  const { toast } = useToast();
  const locale = useLocale();
  const router = useRouter();

  const [specialties, setSpecialties] = useState<string[]>(initial.specialties);
  const [disciplines, setDisciplines] = useState<string[]>(initial.disciplines);
  const [cantons, setCantons] = useState<string[]>(initial.cantons);
  const [hourlyRate, setHourlyRate] = useState(initial.hourlyRate);
  const [linkRows, setLinkRows] = useState<LinkRow[]>(
    initial.links.map((l) => ({ label: l.label ?? "", url: l.url }))
  );
  // Field-level errors. A failed save used to show one generic "please check
  // your input" under the button, and a photographer could not find what to
  // fix (she had typed her website without https://).
  const [linkErrors, setLinkErrors] = useState<Record<number, string>>({});
  const [rateError, setRateError] = useState<string | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(
    initial.portfolio
  );
  const [uploading, setUploading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(0);
  const last = isEdit || step === STEPS.length - 1;
  // The button that led here is gone or says something else now: the new
  // question gets the focus, so that it is read out.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    headingRef.current?.focus();
  }, [step]);
  function goTo(next: number) {
    moved.current = true;
    setSaveError(null);
    setStep(next);
  }

  const specialtyOptions = SHOOT_TYPES.map((v) => ({
    value: v,
    label: tShoot(`types.${v}`),
  }));

  const cantonChoices = cantonOptions(locale);

  const disciplineOptions = DISCIPLINES.map((v) => ({
    value: v,
    label: tShoot(`disciplines.${v}`),
  }));

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    setSaveError(null);
    setUploading(true);
    for (const file of files) {
      try {
        const fd = new FormData();
        // Downscale client-side like the profile portfolio editor does — a
        // photographer batch-selecting full-resolution JPEGs (8–15 MB each)
        // would otherwise have most of them rejected by the server's 5 MB cap.
        fd.append("file", await downscaleImage(file), "photo.jpg");
        const result = await addPortfolioImage(fd);
        if (result.ok) {
          setPortfolio((prev) => [...prev, { id: result.id, url: result.url }]);
        } else {
          // Surface the failure instead of dropping the photo silently.
          setSaveError(tErr(errorKey(result.error)));
        }
      } catch {
        setSaveError(tErr("generic"));
      }
    }
    setUploading(false);
    // Reset input so the same file can be re-selected if needed
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleRemove(id: string) {
    const result = await removePortfolioImage(id);
    if (result.ok) {
      setPortfolio((prev) => prev.filter((p) => p.id !== id));
    } else {
      setSaveError(tErr(errorKey(result.error)));
    }
  }

  function onLinksChange(rows: LinkRow[], changed: number | "all") {
    setLinkRows(rows);
    setLinkErrors((prev) => {
      if (changed === "all") return {};
      if (!(changed in prev)) return prev;
      const next = { ...prev };
      delete next[changed];
      return next;
    });
  }

  /** Puts an answer in, and what was missing out. */
  const answer = (set: (value: string[]) => void) => (value: string[]) => {
    set(value);
    setSaveError(null);
  };

  /** What a step still needs before it can be left. */
  function lacking(of: Step): string | null {
    if (of === "work") {
      if (specialties.length === 0) return t("needSpecialty");
      if (disciplines.length === 0) return t("needDiscipline");
    }
    return of === "area" && cantons.length === 0 ? t("needCanton") : null;
  }

  function handleNext() {
    const problem = lacking(STEPS[step]);
    if (problem) setSaveError(problem);
    else goTo(step + 1);
  }

  async function handleFinish() {
    const problem = STEPS.map(lacking).find((p) => p !== null);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaveError(null);
    const { payload, rowOf } = toLinkPayload(linkRows);
    const input = {
      specialties,
      disciplines,
      coverageCantons: cantons,
      hourlyRateChf: hourlyRate ? Number(hourlyRate) : undefined,
      links: payload,
    };

    // Same schema the server uses, run first so the error lands on the field.
    const check = checkDetailsForm(input, rowOf);
    if (!check.ok) {
      setRateError(check.hourlyRate ? tErr(check.hourlyRate) : null);
      setLinkErrors(
        Object.fromEntries(
          Object.entries(check.links).map(([row, code]) => [row, tErr(code)])
        )
      );
      setSaveError(check.general ? tErr("invalid_input") : t("fixFields"));
      const firstLinkRow = Object.keys(check.links).map(Number).sort((a, b) => a - b)[0];
      const focusId = check.hourlyRate
        ? "onboarding-rate"
        : firstLinkRow !== undefined
          ? linkUrlInputId("onboarding", firstLinkRow)
          : null;
      if (focusId) document.getElementById(focusId)?.focus();
      return;
    }
    setRateError(null);
    setLinkErrors({});

    setSaving(true);
    const result = await savePhotographerDetails(input);
    setSaving(false);
    if (result.ok) {
      if (isEdit) {
        toast(tToast("saved"));
      } else {
        // First run: the photographer just went live. The moment lives in
        // the layout, so it stays up across the push to /home.
        celebrate({
          emblem: "spark",
          title: tWelcome("title"),
          body: tWelcome("body"),
          primary: { label: tWelcome("browse"), href: "/shoots" },
          secondary: { label: tWelcome("overview") },
        });
      }
      router.push(isEdit ? "/profile" : "/home");
      router.refresh();
    } else {
      setSaveError(tErr(errorKey(result.error)));
    }
  }

  const parts: Record<Step, React.ReactNode> = {
    work: (
      <div className={s.work}>
        <ChipMultiSelect
          options={specialtyOptions}
          value={specialties}
          onChange={answer(setSpecialties)}
          label={t("specialties")}
          large
          data-testid="onboarding-specialties"
        />
        <div>
          <Heading className="pb-3">{t("disciplineQuestion")}</Heading>
          <ChipMultiSelect
            options={disciplineOptions}
            value={disciplines}
            onChange={answer(setDisciplines)}
            label={t("disciplines")}
            data-testid="onboarding-disciplines"
          />
        </div>
      </div>
    ),
    area: (
      <div className={s.area}>
        <ChipMultiSelect
          options={cantonChoices}
          value={cantons}
          onChange={answer(setCantons)}
          label={t("cantons")}
          data-testid="onboarding-cantons"
        />
        <SwissMap focus={MIDDLE} label={t("map")}>
          {cantonPlaces.map(({ canton, place }) =>
            place ? (
              <MapDot
                key={canton}
                place={place}
                kind={cantons.includes(canton) ? "here" : "other"}
                label={cantonChoices.find((c) => c.value === canton)?.label}
                onClick={() =>
                  answer(setCantons)(
                    cantons.includes(canton)
                      ? cantons.filter((c) => c !== canton)
                      : [...cantons, canton]
                  )
                }
              />
            ) : null
          )}
        </SwissMap>
      </div>
    ),
    more: (
      <div className={s.more}>
        <div className="flex flex-col gap-10">
          <Field
            id="onboarding-rate"
            label={t("hourlyRate")}
            error={rateError}
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            placeholder="CHF"
            value={hourlyRate}
            onChange={(e) => {
              setHourlyRate(e.target.value);
              setRateError(null);
            }}
          />
          {/* Website, Instagram & co, optionally named per field. */}
          <div role="group" aria-label={t("links")}>
            <p className={fieldLabelClass}>{t("links")}</p>
            <LinksEditor
              rows={linkRows}
              onChange={onLinksChange}
              errors={linkErrors}
              idPrefix="onboarding"
            />
          </div>
        </div>

        <div role="group" aria-label={t("portfolio")}>
          <p className={fieldLabelClass}>{t("portfolio")}</p>
          {portfolio.length > 0 ? (
            <div className={s.photos} data-testid="onboarding-portfolio-grid">
              {portfolio.map((item, i) => (
                <figure key={item.id}>
                  <Image
                    src={item.url}
                    alt=""
                    fill
                    sizes="200px"
                    className="object-cover"
                    // Local Supabase answers on http://127.0.0.1, which Next refuses to fetch.
                    unoptimized={item.url.startsWith("http://")}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    aria-label={t("removePhoto", { number: i + 1 })}
                  >
                    <span aria-hidden="true">✕</span>
                  </button>
                </figure>
              ))}
            </div>
          ) : null}
          {portfolio.length < MAX_PORTFOLIO ? (
            <label className={`${linkClass} ${s.add}`} aria-busy={uploading}>
              {uploading ? t("uploading") : t("addPhotos")}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                data-testid="onboarding-portfolio-input"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </label>
          ) : (
            <p className="pt-2 text-mute">{t("portfolioFull")}</p>
          )}
          <p className="text-[15px] leading-[22px] text-mute">{t("portfolioHint")}</p>
        </div>
      </div>
    ),
  };

  const now = STEPS[step];
  const nav = (
    <>
      {saveError ? (
        <p role="alert" className="pt-6 text-accent">
          {saveError}
        </p>
      ) : null}
      <div className={s.nav}>
        {!isEdit && step > 0 ? (
          <button type="button" className={linkClass} onClick={() => goTo(step - 1)}>
            {tKit("monthBack")}
          </button>
        ) : null}
        <Button
          size="lg"
          className="ml-auto lg:min-w-[220px]"
          pending={saving}
          data-testid={last ? "onboarding-finish" : "onboarding-next"}
          onClick={last ? handleFinish : handleNext}
        >
          {last ? (isEdit ? t("save") : t("finish")) : tKit("monthNext")}
        </Button>
      </div>
    </>
  );

  if (isEdit) {
    return (
      <>
        <Section space="top">
          <Title second={t("editSubtitle")}>{t("editTitle")}</Title>
        </Section>
        {STEPS.map((part, i) => (
          <Section key={part} space={i === 0 ? "near" : "gap"}>
            <Heading className="pb-6">{t(`step.${part}.question`)}</Heading>
            {parts[part]}
            {i === STEPS.length - 1 ? nav : null}
          </Section>
        ))}
      </>
    );
  }

  return (
    <Section space="top">
      <div className={s.head}>
        <Title ref={headingRef} tabIndex={-1} second={t(`step.${now}.question`)}>
          {t(`step.${now}.title`, { name })}
        </Title>
        <p className="shrink-0 text-mute">
          {t("stepOf", { step: step + 1, count: STEPS.length })}
        </p>
      </div>
      {parts[now]}
      {nav}
    </Section>
  );
}

"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, Link } from "@/i18n/navigation";
import { createShootSchema, type CreateShootInput } from "@/lib/validation/shoot";
import { SHOOT_TYPES, DISCIPLINES } from "@/lib/validation/photographer";
import { createShootAction, addShootImage } from "@/lib/actions/shoots";
import { useShootFormTracking } from "@/lib/use-shoot-form-tracking";
import { errorKey } from "@/lib/error-messages";
import { track } from "@/lib/track";
import { downscaleImage } from "@/lib/image-downscale";
import { Spinner } from "@/components/ui/spinner";
import {
  ANON_DRAFT_KEY,
  browserDraftStorage,
  draftKey,
  openDraft,
  openingStep,
  pickDraftValues,
  writeDraft,
  type DraftAccount,
  type DraftContent,
} from "@/lib/shoot-draft";
import {
  createDraftPhotoSaver,
  createIdbPhotoStore,
  dropDraft,
  openDraftPhotos,
  saveDraftNow,
} from "@/lib/shoot-draft-photos";
import { cantonOptions } from "@/lib/canton-names";
import { PhotographerCannotPost } from "@/components/photographer-cannot-post";
import AccountStep, { type RestoredAccount, type VerifiedAccount } from "./account-step";
import PasswordStep from "./password-step";

// Type, where and when, details. Visitors (and an account that still owes its
// first password) get a 4th step, "Konto", after them.
const FORM_STEP_COUNT = 3;
const ACCOUNT_STEP = FORM_STEP_COUNT;
const MAX_REF_IMAGES = 6;
const DRAFT_SAVE_DELAY = 500;

// Mirrors the useForm defaultValues so restore/discard can reset cleanly.
const DEFAULT_VALUES: Partial<CreateShootInput> = {
  type: undefined,
  discipline: "photo",
  durationHours: 4,
  budgetUnclear: false,
};

// Fields per step — used for per-step validation gating
const STEP_FIELDS: Array<Array<keyof CreateShootInput>> = [
  ["discipline", "type"],
  ["locationCity", "locationPostcode", "canton", "shootDate", "durationHours"],
  ["title", "brief", "budgetUnclear", "budgetMinChf", "budgetMaxChf"],
];

// `text-base` (16px) is explicit here so touch keyboards never trigger iOS's
// auto-zoom on focus. The inherited base is already 16px (no html/body
// override), but pinning it guards against a future base change.
const inputClass =
  "w-full border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-mute-2 transition-colors focus:border-ink focus:outline-none";

/**
 * Where the visitor stands on the account step: still has to confirm the
 * email code, turned out to be a photographer, owes the first password, or
 * may publish.
 */
type AccountState = "visitor" | "photographer" | "needsPassword" | "ready";

type NewShootFormProps = {
  /** The place chosen on the landing page; a saved draft's own place wins. */
  place: Pick<CreateShootInput, "locationCity" | "canton"> | null;
  userId: string | null;
  needsPassword: boolean;
  googleEnabled: boolean;
};

type RefImage = { file: File; url: string };

export default function NewShootForm({
  place,
  userId,
  needsPassword,
  googleEnabled,
}: NewShootFormProps) {
  const t = useTranslations("createShoot");
  const tAccount = useTranslations("shootAccount");
  const validationMessage = useValidationMessage();
  const tShoot = useTranslations("shoot");
  const tHelp = useTranslations("clientHelp");
  const tErr = useTranslations("errors");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  // The props describe who opened the form. A correct email code signs the
  // visitor in and Next re-renders the page with new props; the form keeps
  // going on its own state (steps, account), and only the draft moves to the
  // user's key (see the adoption effect below).
  const [initialUserId] = useState(userId);
  const [account, setAccount] = useState<AccountState>(
    userId === null ? "visitor" : needsPassword ? "needsPassword" : "ready"
  );
  const [hasAccountStep, setHasAccountStep] = useState(account !== "ready");
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [accountOpened, setAccountOpened] = useState(false);
  const stepCount = hasAccountStep ? FORM_STEP_COUNT + 1 : FORM_STEP_COUNT;
  const [step, setStep] = useState(0);
  // Without the account step the details step publishes; with it, it leads
  // on, and the account step publishes once the account may.
  const canAdvance = step < stepCount - 1;
  const canPublishHere = hasAccountStep
    ? step === ACCOUNT_STEP && account === "ready"
    : step === FORM_STEP_COUNT - 1;
  const [serverError, setServerError] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  // The draft had reference photos that could not be brought back.
  const [photosLost, setPhotosLost] = useState(false);
  // The visitor's account step as last reported (name, email, code sent at),
  // and as restored from the draft (read once when the step mounts).
  const [accountDraft, setAccountDraft] = useState<DraftAccount | undefined>(undefined);
  const [restoredAccount, setRestoredAccount] = useState<RestoredAccount | null>(null);
  // Reference images are held in memory and uploaded after the shoot is created
  // (the upload needs the new shoot id, which only exists post-insert). A
  // downscaled copy is kept in IndexedDB with the draft.
  const [refImages, setRefImages] = useState<RefImage[]>([]);
  const [photoSaver] = useState(() =>
    createDraftPhotoSaver(createIdbPhotoStore(), downscaleImage)
  );
  // Where the draft is saved: the anon key until the visitor signs in, then
  // the user's key.
  const draftKeyRef = useRef(userId ? draftKey(userId) : ANON_DRAFT_KEY);
  // Step changes the user makes move focus to the new step's heading; the
  // buttons that triggered them are replaced, so focus would otherwise drop
  // to <body>.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const trackForm = useShootFormTracking();
  const focusHeadingOnStep = useRef(false);
  function goToStep(next: number) {
    const target = Math.max(0, Math.min(stepCount - 1, next));
    if (target === ACCOUNT_STEP) setAccountOpened(true);
    focusHeadingOnStep.current = true;
    setStep(target);
  }
  useEffect(() => {
    if (!focusHeadingOnStep.current) return;
    focusHeadingOnStep.current = false;
    headingRef.current?.focus();
  }, [step]);

  // Count how far people get: once per visit per step (the hook dedupes).
  // The account step reports its own events.
  useEffect(() => {
    if (step < FORM_STEP_COUNT) {
      trackForm(`step_${step + 1}` as "step_1" | "step_2" | "step_3");
    }
  }, [step, trackForm]);

  function changeRefImages(next: RefImage[]) {
    setRefImages(next);
    void photoSaver.save(
      () => draftKeyRef.current,
      next.map((r) => r.file)
    );
  }

  function addRefFiles(files: FileList | null) {
    if (!files) return;
    const incoming = Array.from(files).filter((f) =>
      f.type.startsWith("image/")
    );
    const room = MAX_REF_IMAGES - refImages.length;
    if (room <= 0 || incoming.length === 0) return;
    setPhotosLost(false);
    changeRefImages([
      ...refImages,
      ...incoming.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  }

  function removeRefImage(url: string) {
    const target = refImages.find((r) => r.url === url);
    if (target) URL.revokeObjectURL(target.url);
    changeRefImages(refImages.filter((r) => r.url !== url));
  }

  const today = new Date().toISOString().split("T")[0];

  const {
    register,
    handleSubmit,
    setValue,
    control,
    trigger,
    reset,
    getValues,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<CreateShootInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: localizedZodResolver(createShootSchema) as any,
    defaultValues: { ...DEFAULT_VALUES, ...place },
    mode: "onTouched",
  });

  // One publish at a time, and none after a success (the page is already on
  // its way to the new shoot): a double click must never create two shoots.
  const publishing = useRef(false);
  const published = useRef(false);

  const budgetUnclear = useWatch({ control, name: "budgetUnclear" });
  const selectedType = useWatch({ control, name: "type" });
  const selectedDiscipline = useWatch({ control, name: "discipline" });
  // All form values, reactive — drives the debounced autosave below.
  const watchedValues = useWatch({ control });

  // The draft as it stands now (values, step, photo count, account step).
  function currentDraft(): DraftContent {
    return {
      values: pickDraftValues(getValues()),
      step,
      photoCount: refImages.length,
      account: account === "visitor" ? accountDraft : undefined,
    };
  }

  // Restore once on mount: a visitor's draft (younger than 24 h), or the
  // user's, adopting a visitor draft left on this device (reload after the
  // email code, back from Google). Text at once, photos when IndexedDB answers.
  useEffect(() => {
    const opened = openDraft(browserDraftStorage(), userId ? draftKey(userId) : null);
    draftKeyRef.current = opened.key;
    const { draft } = opened;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from
       localStorage (an external store), like the repo's theme toggle. */
    if (draft) {
      reset({ ...DEFAULT_VALUES, ...(draft.values.locationCity ? null : place), ...draft.values });
      const opening = openingStep(draft.step, {
        hasAccountStep,
        needsPassword: account === "needsPassword",
      });
      setStep(opening);
      if (account === "visitor" && draft.account) {
        setAccountDraft(draft.account);
        setRestoredAccount({ account: draft.account, now: opened.openedAt });
      }
      if (account === "visitor" && opening === ACCOUNT_STEP) setAccountOpened(true);
      setDraftRestored(true);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    let cancelled = false;
    void openDraftPhotos(photoSaver.store, opened).then(({ files, lost }) => {
      if (cancelled) return;
      photoSaver.keep(files);
      if (files.length > 0) {
        setRefImages((prev) =>
          prev.length > 0 ? prev : files.map((file) => ({ file, url: URL.createObjectURL(file) }))
        );
      }
      setPhotosLost(lost);
    });
    return () => {
      cancelled = true;
    };
    // Restore is intentionally mount-only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced autosave of the draft. Never persists an all-default draft (so
  // a fresh page load leaves no draft behind). The effect skips its OWN first
  // invocation (the mount render) so a freshly-loaded page never writes back
  // before the user has touched anything; every later render restarts the
  // delay, so what is written is always one consistent render.
  const persistDraft = useEffectEvent(() => {
    if (published.current) return;
    writeDraft(browserDraftStorage(), draftKeyRef.current, currentDraft());
  });
  const saveEffectRuns = useRef(0);
  useEffect(() => {
    saveEffectRuns.current += 1;
    if (saveEffectRuns.current === 1) return;
    const timer = setTimeout(() => persistDraft(), DRAFT_SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [watchedValues, step, account, accountDraft, refImages.length]);

  // The account step reports name, email and when the code was sent. A new
  // code is saved at once, not after the delay: the visitor is about to
  // switch to the mail app, and phones often reload the tab on the way back.
  function onAccountDraftChange(next: DraftAccount) {
    setAccountDraft(next);
    if (next.codeSentAt !== null && next.codeSentAt !== accountDraft?.codeSentAt) {
      writeDraft(browserDraftStorage(), draftKeyRef.current, {
        ...currentDraft(),
        account: next,
      });
    }
  }

  // The visitor is signed in now (the email code, or its link opened in
  // another tab; the page re-rendered with a user id): the order moves to
  // the user's key, photos included, so a reload or Back from here finds it.
  const adoptIntoUserKey = useEffectEvent((id: string) => {
    const userKey = draftKey(id);
    draftKeyRef.current = userKey;
    if (published.current) return;
    const storage = browserDraftStorage();
    writeDraft(storage, userKey, { ...currentDraft(), account: undefined });
    storage.removeItem(ANON_DRAFT_KEY);
    const files = refImages.map((r) => r.file);
    if (files.length > 0) {
      // This tab's photos are the order's. Stored from memory, not moved:
      // another tab that opened the email link may already have moved the
      // visitor's copies, and moving an empty key would delete them.
      void photoSaver
        .save(() => userKey, files)
        .then(() => photoSaver.store.clear(ANON_DRAFT_KEY));
    } else {
      void photoSaver.store.move(ANON_DRAFT_KEY, userKey);
    }
  });
  useEffect(() => {
    if (userId && draftKeyRef.current === ANON_DRAFT_KEY) adoptIntoUserKey(userId);
  }, [userId]);

  // Google leaves the page: draft and photos are stored first, not after the
  // autosave delay.
  async function saveBeforeGoogle() {
    await saveDraftNow(
      browserDraftStorage(),
      photoSaver,
      draftKeyRef.current,
      currentDraft(),
      refImages.map((r) => r.file)
    );
  }

  function discardDraft() {
    void dropDraft(browserDraftStorage(), photoSaver, draftKeyRef.current);
    for (const r of refImages) URL.revokeObjectURL(r.url);
    setRefImages([]);
    setPhotosLost(false);
    setAccountOpened(false);
    setAccountDraft(undefined);
    setRestoredAccount(null);
    reset({ ...DEFAULT_VALUES, ...place });
    setStep(0);
    setDraftRestored(false);
  }

  async function handleNext() {
    const valid = await trigger(STEP_FIELDS[step]);
    if (valid) goToStep(step + 1);
  }

  // Publishing validates every step. A restored draft can hide an invalid
  // value on an earlier step (e.g. a date that has passed); show that step
  // so the error is visible instead of the button silently doing nothing.
  function onInvalid(fieldErrors: FieldErrors<CreateShootInput>) {
    const first = STEP_FIELDS.findIndex((fields) => fields.some((f) => fieldErrors[f]));
    if (first !== -1 && first !== step) goToStep(first);
  }

  async function onSubmit(values: CreateShootInput) {
    setServerError(null);
    const result = await createShootAction(values);
    if (!result.ok) {
      setServerError(tErr(errorKey(result.error)));
      if (result.error === "needs_password") {
        // The account still owes its first password: show that step.
        setHasAccountStep(true);
        setAccount("needsPassword");
        focusHeadingOnStep.current = true;
        setStep(ACCOUNT_STEP);
      }
      return;
    }
    published.current = true;
    track("post_shoot");
    trackForm("published");
    // The shoot exists now — drop the saved draft (and its photos) so the
    // next visit is clean.
    void dropDraft(browserDraftStorage(), photoSaver, draftKeyRef.current);
    // Upload reference images now that we have the shoot id. Failures are
    // non-fatal (the shoot already exists), but must not be silently swallowed
    // or let an exception strand the user on the form — count them and tell the
    // detail page so it can warn instead of showing a brief with missing refs.
    let failed = 0;
    for (const { file } of refImages) {
      try {
        const fd = new FormData();
        // Phone originals (5–8 MB) exceed the upload limit; send at most
        // 2000px like every other uploader in the app.
        fd.append("file", await photoSaver.small(file), "reference.jpg");
        const r = await addShootImage(result.id, fd);
        if (!r.ok) failed++;
      } catch {
        failed++;
      }
    }
    // ?published=1 makes the detail page show the "your shoot is live"
    // moment, with how many matching photographers can now send offers.
    const query = failed > 0 ? `?published=1&imgFailed=${failed}` : "?published=1";
    router.push(`/shoots/${result.id}${query}`);
    router.refresh();
  }

  async function publish() {
    if (publishing.current || published.current) return;
    publishing.current = true;
    try {
      await handleSubmit(onSubmit, onInvalid)();
    } catch {
      // The request itself failed (connection lost); the draft is kept.
      setServerError(tErr("generic"));
    } finally {
      publishing.current = false;
    }
  }

  async function onVerified({ role, needsPassword, email, name }: VerifiedAccount) {
    setServerError(null);
    if (role === "photographer") {
      // Signed in now, but only clients post. The draft stays.
      setAccount("photographer");
      return;
    }
    setVerifiedEmail(email);
    setVerifiedName(name);
    if (needsPassword) {
      setAccount("needsPassword");
      return;
    }
    setAccount("ready");
    await publish();
  }

  // Signed in without this tab's code check: the visitor tapped the link in
  // the code email in this browser, and the page came back signed in (the
  // account step refreshes it when the tab is shown again). Go on to the
  // password step, or to "ready" with the publish button: never publish by
  // itself here, the order may already have been sent from the other tab.
  // (A photographer gets the page's own message instead of this form.)
  // After this tab's own code check onVerified runs too and publishes as
  // before; both set the same state.
  const continueSignedIn = useEffectEvent(() => {
    if (account !== "visitor") return;
    trackForm("code_ok");
    setVerifiedEmail(accountDraft?.email || null);
    setVerifiedName(accountDraft?.name || null);
    setAccount(needsPassword ? "needsPassword" : "ready");
  });
  useEffect(() => {
    // Reacts once to the server's session (an external system) arriving
    // through the props.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (userId) continueSignedIn();
  }, [userId]);

  async function onPasswordSet() {
    setAccount("ready");
    await publish();
  }

  const stepHeadings = [
    t("stepType"),
    t("stepWhere"),
    t("stepDetails"),
    t("stepAccount"),
  ];

  return (
    <div className="mx-auto max-w-3xl">
      {/* Progress bar + close */}
      <div className="flex items-center gap-6">
        <span className="label tabular shrink-0 text-mute">
          {String(step + 1).padStart(2, "0")} / {String(stepCount).padStart(2, "0")}
        </span>
        <div className="flex flex-1 gap-1.5">
          {Array.from({ length: stepCount }).map((_, i) => (
            <span
              key={i}
              className={`h-px flex-1 transition-colors ${
                i <= step ? "bg-ink" : "bg-line"
              }`}
            />
          ))}
        </div>
        <Link
          href={initialUserId ? "/home" : "/"}
          aria-label={t("back")}
          className="press shrink-0 text-mute hover:text-ink"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
      </div>

      {/* Step heading */}
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-12 text-4xl font-semibold leading-[1.05] tracking-tight text-ink outline-none sm:text-5xl"
      >
        {stepHeadings[step]}
      </h1>
      <p data-testid="shoot-free-note" className="mt-3 text-sm text-mute">
        {tHelp("freeNote")}
      </p>

      {draftRestored && (
        <div
          role="status"
          className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border border-line bg-surface px-4 py-3 text-sm text-mute"
        >
          <span>{t("draftRestored")}</span>
          <button
            type="button"
            data-testid="shoot-draft-discard"
            onClick={discardDraft}
            className="press -mx-2 inline-flex min-h-[44px] items-center px-2 font-medium text-accent hover:underline"
          >
            {t("discardDraft")}
          </button>
          {photosLost && (
            <p data-testid="shoot-photos-lost" className="basis-full text-ink">
              {t("photosLost")}
            </p>
          )}
        </div>
      )}

      {/* ── Account step (visitors; accounts that owe their first password).
          Above the shoot <form>, not in it: it has forms of its own. The
          shoot form below then holds only the error and Back / Publish.
          Once opened, the visitor's part stays mounted (hidden on the other
          steps), so going Back to fix a detail keeps the name, the email
          and the code already sent. ── */}
      {account === "visitor" && accountOpened && (
        <div hidden={step !== ACCOUNT_STEP} className="mt-10">
          <AccountStep
            onVerified={onVerified}
            restored={restoredAccount}
            onDraftChange={onAccountDraftChange}
            googleEnabled={googleEnabled}
            onBeforeGoogle={saveBeforeGoogle}
          />
        </div>
      )}
      {step === ACCOUNT_STEP && account !== "visitor" && (
        <div className="mt-10 flex flex-col gap-5">
          {account === "photographer" && <PhotographerCannotPost headingLevel="h2" />}
          {account === "needsPassword" && (
            <PasswordStep
              email={verifiedEmail}
              displayName={verifiedName}
              publishing={isSubmitting}
              onPasswordSet={onPasswordSet}
            />
          )}
          {account === "ready" && (
            <p role="status" className="text-[15px] leading-relaxed text-mute">
              {isSubmitting ? tAccount("publishing") : tAccount("ready")}
            </p>
          )}
        </div>
      )}

      {/* <form> is not in the rule's interactive-elements list, but the onKeyDown
          below only customizes the Enter key's already-native form behaviour
          (advance instead of submit) and doesn't add or remove any keyboard
          functionality. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <form
        onSubmit={(e) => {
          // Only a publishing step may submit. Anything else (a click whose
          // default action lands after the step flipped, a stray Enter) is
          // swallowed, so advancing can never publish or validate early.
          e.preventDefault();
          if (canPublishHere) void publish();
        }}
        onKeyDown={(e) => {
          // Enter in a field advances the step (matching the last step's
          // submit) instead of doing nothing; Shift+Enter / textareas keep
          // their newline behaviour, and buttons keep Enter as a click.
          const tag = (e.target as HTMLElement).tagName;
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            canAdvance &&
            tag !== "TEXTAREA" &&
            tag !== "BUTTON"
          ) {
            e.preventDefault();
            handleNext();
          }
        }}
        noValidate
        className={`${step === ACCOUNT_STEP ? "mt-5" : "mt-10"} flex flex-col gap-5`}
      >
        {/* ── Step 0: Type of shoot — editorial option rows ── */}
        {step === 0 && (
          <div className="flex flex-col gap-3">
            {/* Discipline: photo or video */}
            <div className="mb-2 flex gap-2">
              {DISCIPLINES.map((d) => {
                const active = selectedDiscipline === d;
                return (
                  <button
                    key={d}
                    type="button"
                    data-testid={`shoot-discipline-${d}`}
                    onClick={() =>
                      setValue("discipline", d, { shouldValidate: true })
                    }
                    aria-pressed={active}
                    className={`press flex-1 border px-5 py-3 text-sm font-medium transition-colors ${
                      active
                        ? "border-ink bg-ink text-paper"
                        : "border-line text-ink hover:border-mute-2"
                    }`}
                  >
                    {tShoot(`disciplines.${d}`)}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3">
              {SHOOT_TYPES.map((v) => {
                const active = selectedType === v;
                return (
                  <button
                    key={v}
                    type="button"
                    data-testid={`shoot-type-${v}`}
                    onClick={() => setValue("type", v, { shouldValidate: true })}
                    aria-pressed={active}
                    className={`press flex items-center justify-between gap-4 border px-6 py-5 text-left transition-colors ${
                      active ? "border-ink bg-surface" : "border-line bg-paper hover:border-mute-2"
                    }`}
                  >
                    <span>
                      <span className="block text-lg font-semibold tracking-tight text-ink">
                        {tShoot(`types.${v}`)}
                      </span>
                      <span className="mt-1 block text-sm text-mute">
                        {tShoot(`typeDesc.${v}`)}
                      </span>
                    </span>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center border transition-colors ${
                        active ? "border-accent bg-accent text-paper" : "border-line"
                      }`}
                    >
                      {active && (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M5 12l5 5L20 7" />
                        </svg>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            {errors.type && (
              <p className="text-[13px] text-accent break-words">{validationMessage(errors.type)}</p>
            )}
          </div>
        )}

        {/* ── Step 1: Where and when ── */}
        {step === 1 && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-city" className="label text-mute">{t("fieldCity")}</label>
              <input id="shoot-city" data-testid="shoot-city" type="text" {...register("locationCity")} className={inputClass} />
              {errors.locationCity && <p className="text-[13px] text-accent break-words">{validationMessage(errors.locationCity)}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-postcode" className="label text-mute">{t("fieldPostcode")}</label>
              <input id="shoot-postcode" data-testid="shoot-postcode" type="text" inputMode="numeric" maxLength={4} {...register("locationPostcode")} className={inputClass} />
              {errors.locationPostcode && <p className="text-[13px] text-accent break-words">{validationMessage(errors.locationPostcode)}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-canton" className="label text-mute">{t("fieldCanton")}</label>
              <select id="shoot-canton" data-testid="shoot-canton" {...register("canton")} className={inputClass}>
                <option value="" />
                {cantonOptions(locale).map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {errors.canton && <p className="text-[13px] text-accent break-words">{validationMessage(errors.canton)}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-date" className="label text-mute">{t("fieldDate")}</label>
              <input id="shoot-date" data-testid="shoot-date" type="date" min={today} {...register("shootDate")} className={inputClass} />
              {errors.shootDate && <p className="text-[13px] text-accent break-words">{validationMessage(errors.shootDate)}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-duration" className="label text-mute">{t("fieldDuration")}</label>
              <input id="shoot-duration" data-testid="shoot-duration" type="number" min={1} max={24} {...register("durationHours", { valueAsNumber: true })} className={inputClass} />
              {errors.durationHours && <p className="text-[13px] text-accent break-words">{validationMessage(errors.durationHours)}</p>}
            </div>
          </div>
        )}

        {/* ── Step 2: Details and budget ── */}
        {step === 2 && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-title" className="label text-mute">{t("fieldTitle")}</label>
        <p className="text-[13px] text-mute">{t("titleOptionalHint")}</p>
              <input id="shoot-title" data-testid="shoot-title" type="text" {...register("title")} className={inputClass} />
              {errors.title && <p className="text-[13px] text-accent break-words">{validationMessage(errors.title)}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-brief" className="label text-mute">{t("fieldBrief")}</label>
              <textarea id="shoot-brief" data-testid="shoot-brief" rows={5} placeholder={t("briefPlaceholder")} {...register("brief")} className={`${inputClass} resize-y`} />
              {errors.brief && <p className="text-[13px] text-accent break-words">{validationMessage(errors.brief)}</p>}
            </div>

            <label className="flex items-center gap-3 text-[15px] text-ink">
              <input
                type="checkbox"
                data-testid="shoot-budget-unclear"
                className="h-5 w-5 accent-ink"
                {...register("budgetUnclear", {
                  onChange: (e) => {
                    if (e.target.checked) {
                      setValue("budgetMinChf", undefined);
                      setValue("budgetMaxChf", undefined);
                      clearErrors(["budgetMinChf", "budgetMaxChf"]);
                    }
                  },
                })}
              />
              {t("budgetUnclear")}
            </label>

            {!budgetUnclear && (
              <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-budget-min" className="label text-mute">{t("fieldBudgetMin")}</label>
              <input id="shoot-budget-min" data-testid="shoot-budget-min" type="number" min={1} {...register("budgetMinChf", { valueAsNumber: true })} className={inputClass} />
              {errors.budgetMinChf && <p className="text-[13px] text-accent break-words">{validationMessage(errors.budgetMinChf)}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shoot-budget-max" className="label text-mute">{t("fieldBudgetMax")}</label>
              <input id="shoot-budget-max" data-testid="shoot-budget-max" type="number" min={1} {...register("budgetMaxChf", { valueAsNumber: true })} className={inputClass} />
              {errors.budgetMaxChf && <p className="text-[13px] text-accent break-words">{validationMessage(errors.budgetMaxChf)}</p>}
            </div>
              </>
            )}

            {/* Reference images — optional */}
            <div className="flex flex-col gap-2">
              <span className="label text-mute">{t("fieldReferences")}</span>
              <p className="text-[13px] text-mute">{t("referencesHint")}</p>

              <div className="mt-1 flex flex-wrap gap-3">
                {refImages.map((img) => (
                  <div key={img.url} className="group relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt=""
                      data-testid="shoot-ref-image"
                      width={96}
                      height={96}
                      loading="lazy"
                      decoding="async"
                      className="h-24 w-24 border border-line object-cover grayscale"
                    />
                    <button
                      type="button"
                      onClick={() => removeRefImage(img.url)}
                      className="press absolute right-1 top-1 border border-line bg-paper/80 px-1.5 py-0.5 text-xs text-ink opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                      aria-label={tCommon("remove")}
                    >
                      ✕
                    </button>
                  </div>
                ))}

                {refImages.length < MAX_REF_IMAGES && (
                  <label className="press flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-line text-mute hover:border-mute-2 hover:text-ink">
                    <span className="text-2xl leading-none">+</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      data-testid="shoot-references-input"
                      onChange={(e) => {
                        addRefFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>
        )}

        {serverError && (
          <p role="alert" className="text-[14px] text-accent">
            {serverError}
          </p>
        )}

        {/* Navigation */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-8">
          <button
            type="button"
            data-testid="shoot-back"
            onClick={() => goToStep(step - 1)}
            disabled={step === 0}
            className="press text-sm font-medium text-mute transition-colors hover:text-ink disabled:invisible"
          >
            {t("back")}
          </button>

          {canAdvance ? (
            <button
              key="next"
              type="button"
              data-testid="shoot-next"
              onClick={(e) => {
                // The step flips before the click's default action runs; the
                // distinct keys stop React reusing this node as the submit
                // button, and preventDefault stops any activation outright.
                e.preventDefault();
                handleNext();
              }}
              className="press inline-flex items-center gap-2 bg-ink px-7 py-3.5 text-sm font-medium text-paper"
            >
              {t("next")}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          ) : canPublishHere ? (
            <button
              key="submit"
              type="submit"
              data-testid="shoot-submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting || undefined}
              className="press inline-flex items-center gap-2 bg-ink px-7 py-3.5 text-sm font-medium text-paper disabled:opacity-50"
            >
              {t("submit")}
              {isSubmitting ? (
                // Publishing + uploading reference photos can take a few
                // seconds on a phone connection — show it's working.
                <Spinner className="h-[18px] w-[18px]" />
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              )}
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}

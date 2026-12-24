"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { leadClass, linkClass, Section, TextLink, Title } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { DetailsFields } from "@/components/shoot-form/details-fields";
import { focusFirstError, type ShootForm } from "@/components/shoot-form/form";
import { ReferencePhotos } from "@/components/shoot-form/reference-photos";
import { ShootPreview } from "@/components/shoot-form/shoot-preview";
import { useAutoTitle } from "@/components/shoot-form/use-auto-title";
import { useLocated } from "@/components/shoot-form/use-located";
import { WhereWhen } from "@/components/shoot-form/where-when";
import { regionTag } from "@/lib/format";
import type { LandingTypePhotos } from "@/lib/landing-photographers";
import type { ShootFormStart } from "@/lib/shoot-form-start";
import { createShootSchema, type CreateShootInput } from "@/lib/validation/shoot";
import { invitePhotographerAction } from "@/lib/actions/invites";
import { createShootAction, addShootImage } from "@/lib/actions/shoots";
import {
  currentShootFormVisit,
  finishShootFormVisit,
  useShootFormTracking,
} from "@/lib/use-shoot-form-tracking";
import { errorKey } from "@/lib/error-messages";
import { useStepHistory } from "@/lib/use-step-history";
import { track } from "@/lib/track";
import { downscaleImage } from "@/lib/image-downscale";
import {
  ANON_DRAFT_KEY,
  MAX_DRAFT_PHOTOS,
  browserDraftStorage,
  draftKey,
  openDraft,
  openingStep,
  pickDraftValues,
  writeDraft,
  type AskedPhotographer,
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
import { PhotographerCannotPost } from "@/components/photographer-cannot-post";
import AccountStep, { type RestoredAccount, type VerifiedAccount } from "./account-step";
import PasswordStep from "./password-step";
import { TypeStep } from "./type-step";
import s from "@/components/shoot-form/shoot-form.module.css";

// Type, where and when, details. Visitors (and an account that still owes its
// first password) get a 4th step, the account, after them.
const TYPE_STEP = 0;
const WHERE_STEP = 1;
const DETAILS_STEP = 2;
const FORM_STEP_COUNT = 3;
const ACCOUNT_STEP = FORM_STEP_COUNT;
const DRAFT_SAVE_DELAY = 500;
/** The second click of a double click comes within this time. */
const DOUBLE_CLICK_MS = 600;

// Mirrors the useForm defaultValues so restore/discard can reset cleanly.
const DEFAULT_VALUES: Partial<CreateShootInput> = {
  type: undefined,
  discipline: "photo",
  durationHours: 4,
  budgetUnclear: false,
};

// Fields per step — used for per-step validation gating
const STEP_FIELDS: Array<Array<keyof CreateShootInput>> = [
  ["type"],
  ["locationCity", "locationPostcode", "canton", "shootDate", "startTime"],
  [
    "title",
    "brief",
    "durationHours",
    "discipline",
    "budgetUnclear",
    "budgetMinChf",
    "budgetMaxChf",
  ],
];

/**
 * Where the visitor stands on the account step: still has to confirm the
 * email code, turned out to be a photographer, owes the first password, or
 * may publish.
 */
type AccountState = "visitor" | "photographer" | "needsPassword" | "ready";

type NewShootFormProps = {
  /** What the link here already knew; a saved draft's own answers win. */
  start: ShootFormStart;
  /** Whose profile the visitor comes from. */
  asked: AskedPhotographer | null;
  /** A photographer's photos for each type that has some. */
  types: LandingTypePhotos[];
  userId: string | null;
  needsPassword: boolean;
  googleEnabled: boolean;
};

type RefImage = { file: File; url: string };

/** Where the answers so far lead to; publishing checks them all again. */
function furthestStep({ type, locationCity, canton, shootDate }: Partial<CreateShootInput>) {
  if (!type) return TYPE_STEP;
  return locationCity && canton && shootDate ? ACCOUNT_STEP : WHERE_STEP;
}

/** The start for a restored draft: its place and postcode only go together. */
function startWithout(draft: Partial<CreateShootInput>, start: ShootFormStart): ShootFormStart {
  if (!draft.locationCity) return start;
  const { type, startTime } = start;
  return { type, startTime };
}

export default function NewShootForm({
  start,
  asked: askedHere,
  types,
  userId,
  needsPassword,
  googleEnabled,
}: NewShootFormProps) {
  const t = useTranslations("createShoot");
  const tAccount = useTranslations("shootAccount");
  const tShoot = useTranslations("shoot");
  const tLanding = useTranslations("landing");
  const tHelp = useTranslations("clientHelp");
  const tErr = useTranslations("errors");
  const tKit = useTranslations("kit");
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
  // Gets an invitation as soon as the order is online.
  const [asked, setAsked] = useState(askedHere);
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
  // When this step appeared, until something is done on it. "Publish" stands
  // where "Next" was a moment ago: a double click must not go through to it.
  const untouchedSince = useRef(-Infinity);
  function showStep(target: number) {
    untouchedSince.current = performance.now();
    if (target === ACCOUNT_STEP) setAccountOpened(true);
    focusHeadingOnStep.current = true;
    setStep(target);
  }
  const steps = useStepHistory({
    show: showStep,
    furthest: () => Math.min(stepCount - 1, furthestStep(getValues())),
  });
  function goToStep(next: number) {
    steps.go(step, Math.max(0, Math.min(stepCount - 1, next)));
  }
  useEffect(() => {
    if (!focusHeadingOnStep.current) return;
    focusHeadingOnStep.current = false;
    headingRef.current?.focus();
  }, [step, account]);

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
    const room = MAX_DRAFT_PHOTOS - refImages.length;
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
    defaultValues: { ...DEFAULT_VALUES, ...start },
    mode: "onTouched",
  });

  // One publish at a time, and none after a success (the page is already on
  // its way to the new shoot): a double click must never create two shoots.
  const publishing = useRef(false);
  const published = useRef(false);

  const form: ShootForm = { register, control, setValue, clearErrors, errors };
  const [type, city, canton, shootDate] = useWatch({
    control,
    name: ["type", "locationCity", "canton", "shootDate"],
  });
  const autoTitle = useAutoTitle(control);
  // The map is on the second step; until then nobody needs the list of places.
  const located = useLocated(step >= WHERE_STEP ? city : undefined, canton);
  // All form values, reactive — drives the debounced autosave below.
  const watchedValues = useWatch({ control });

  // The draft as it stands now (values, step, photo count, account step).
  function currentDraft(): DraftContent {
    return {
      values: pickDraftValues(getValues()),
      step,
      photoCount: refImages.length,
      account: account === "visitor" ? accountDraft : undefined,
      asked: asked ?? undefined,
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
      reset({ ...DEFAULT_VALUES, ...startWithout(draft.values, start), ...draft.values });
      const opening = openingStep(draft.step, {
        hasAccountStep,
        needsPassword: account === "needsPassword",
      });
      setStep(opening);
      steps.startAt(opening);
      // Back from Google or the email's link, the address says it no more.
      if (!askedHere && draft.asked) setAsked(draft.asked);
      if (account === "visitor" && draft.account) {
        setAccountDraft(draft.account);
        setRestoredAccount({ account: draft.account, now: opened.openedAt });
      }
      if (account === "visitor" && opening === ACCOUNT_STEP) setAccountOpened(true);
      setDraftRestored(true);
    } else {
      steps.startAt(TYPE_STEP);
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
  }, [watchedValues, step, account, accountDraft, asked, refImages.length]);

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
    setAsked(askedHere);
    reset({ ...DEFAULT_VALUES, ...start });
    setStep(TYPE_STEP);
    steps.startAt(TYPE_STEP);
    setDraftRestored(false);
  }

  const formRef = useRef<HTMLFormElement>(null);

  async function handleNext() {
    const valid = await trigger(STEP_FIELDS[step]);
    if (valid) goToStep(step + 1);
    else focusFirstError(formRef.current);
  }

  // Publishing validates every step. A restored draft can hide an invalid
  // value on an earlier step (e.g. a date that has passed); show that step
  // so the error is visible instead of the button silently doing nothing.
  function onInvalid(fieldErrors: FieldErrors<CreateShootInput>) {
    const first = STEP_FIELDS.findIndex((fields) => fields.some((f) => fieldErrors[f]));
    if (first !== -1 && first !== step) goToStep(first);
    else focusFirstError(formRef.current);
  }

  async function onSubmit(values: CreateShootInput) {
    setServerError(null);
    const result = await createShootAction(values, currentShootFormVisit());
    if (!result.ok) {
      setServerError(tErr(errorKey(result.error)));
      if (result.error === "needs_password") {
        // The account still owes its first password: show that step.
        setHasAccountStep(true);
        setAccount("needsPassword");
        steps.go(step, ACCOUNT_STEP);
      }
      return;
    }
    published.current = true;
    track("post_shoot");
    finishShootFormVisit();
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
    // Whether it worked is looked up there: the page says it either way.
    if (asked) await invitePhotographerAction(asked.id, result.id).catch(() => null);
    // ?published=1 makes the detail page show the "your shoot is live"
    // moment, with how many matching photographers can now send offers.
    const query = new URLSearchParams({ published: "1" });
    if (asked) query.set("fuer", asked.id);
    if (failed > 0) query.set("imgFailed", String(failed));
    router.push(`/shoots/${result.id}?${query}`);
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
      // The code field is gone with the focus in it.
      focusHeadingOnStep.current = true;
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

  const heading = ((): { title: string; second?: string } => {
    switch (step) {
      case TYPE_STEP:
        return { title: t("newTitle"), second: tLanding("typesTitle") };
      case WHERE_STEP:
        return {
          title: !type ? t("newTitle") : type === "other" ? t("otherType") : tShoot(`types.${type}`),
          second: t("askWhere"),
        };
      case DETAILS_STEP:
        return {
          title:
            autoTitle && shootDate
              ? t("detailsTitle", {
                  title: autoTitle,
                  date: new Intl.DateTimeFormat(regionTag(locale), {
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  }).format(new Date(`${shootDate}T00:00:00Z`)),
                })
              : t("newTitle"),
          second: t("askDetails"),
        };
      default:
        // A photographer cannot go on; the message below says why.
        if (account === "photographer") return { title: t("newTitle") };
        return {
          title: t("accountTitle"),
          second: t(
            account === "visitor"
              ? "askAccount"
              : account === "needsPassword"
                ? "askPassword"
                : "askPublish"
          ),
        };
    }
  })();

  const preview = (
    <ShootPreview
      control={control}
      autoTitle={autoTitle}
      located={located}
      photoUrl={refImages[0]?.url}
      mayAddPhotos={step === DETAILS_STEP}
    />
  );

  return (
    <Section space="top">
      <div className={s.head}>
        <Title ref={headingRef} tabIndex={-1} second={heading.second}>
          {heading.title}
        </Title>
        <p className="text-mute">{t("stepOf", { current: step + 1, total: stepCount })}</p>
      </div>

      {draftRestored && (
        <div
          role="status"
          className="mb-8 flex flex-wrap items-baseline justify-between gap-x-6 border-y border-line py-2 text-mute"
        >
          <span>{t("draftRestored")}</span>
          <button
            type="button"
            data-testid="shoot-draft-discard"
            onClick={discardDraft}
            className={`${linkClass} text-ink`}
          >
            {t("discardDraft")}
          </button>
          {photosLost && (
            <p data-testid="shoot-photos-lost" className="basis-full pb-2 text-ink">
              {t("photosLost")}
            </p>
          )}
        </div>
      )}

      {asked && account !== "photographer" ? (
        <div
          data-testid="shoot-asked"
          className="mb-8 flex flex-wrap items-baseline justify-between gap-x-6 border-y border-line py-2"
        >
          <span>{t("asked", { name: asked.name })}</span>
          <button type="button" onClick={() => setAsked(null)} className={linkClass}>
            {t("askedOff")}
          </button>
        </div>
      ) : null}

      {/* ── Account step (visitors; accounts that owe their first password).
          Above the shoot <form>, not in it: it has forms of its own. The
          shoot form below then holds only the error and Back / Publish.
          Once opened, the visitor's part stays mounted (hidden on the other
          steps), so going Back to fix a detail keeps the name, the email
          and the code already sent. ── */}
      {account === "visitor" && accountOpened && (
        <div hidden={step !== ACCOUNT_STEP} className={s.details}>
          <AccountStep
            onVerified={onVerified}
            restored={restoredAccount}
            onDraftChange={onAccountDraftChange}
            googleEnabled={googleEnabled}
            onBeforeGoogle={saveBeforeGoogle}
          />
          {preview}
        </div>
      )}
      {step === ACCOUNT_STEP && account === "photographer" && (
        <PhotographerCannotPost headingLevel="h2" />
      )}
      {step === ACCOUNT_STEP && (account === "needsPassword" || account === "ready") && (
        <div className={s.details}>
          {account === "needsPassword" ? (
            <PasswordStep
              email={verifiedEmail}
              displayName={verifiedName}
              publishing={isSubmitting}
              onPasswordSet={onPasswordSet}
            />
          ) : (
            <p role="status" className={leadClass}>
              {isSubmitting ? tAccount("publishing") : tAccount("ready")}
            </p>
          )}
          {preview}
        </div>
      )}

      {/* <form> is not in the rule's interactive-elements list, but the onKeyDown
          below only customizes the Enter key's already-native form behaviour
          (advance instead of submit) and doesn't add or remove any keyboard
          functionality. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <form
        ref={formRef}
        onSubmit={(e) => {
          // Only a publishing step may submit. Anything else (a click whose
          // default action lands after the step flipped, a stray Enter) is
          // swallowed, so advancing can never publish or validate early.
          e.preventDefault();
          if (performance.now() - untouchedSince.current < DOUBLE_CLICK_MS) return;
          if (canPublishHere) void publish();
        }}
        onInput={() => {
          untouchedSince.current = -Infinity;
        }}
        onKeyDown={(e) => {
          // Enter in a field advances the step (matching the last step's
          // submit) instead of doing nothing; Shift+Enter / textareas keep
          // their newline behaviour, and buttons keep Enter as a click. The
          // place search takes Enter for itself while its list is open.
          const tag = (e.target as HTMLElement).tagName;
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.defaultPrevented &&
            canAdvance &&
            tag !== "TEXTAREA" &&
            tag !== "BUTTON" &&
            tag !== "A"
          ) {
            e.preventDefault();
            void handleNext();
          }
        }}
        noValidate
      >
        {step === TYPE_STEP && <TypeStep form={form} types={types} />}
        {step === WHERE_STEP && <WhereWhen form={form} located={located} />}
        {step === DETAILS_STEP && (
          <div className={s.details}>
            <DetailsFields form={form} autoTitle={autoTitle}>
              <ReferencePhotos
                urls={refImages.map((r) => r.url)}
                onAdd={addRefFiles}
                onRemove={removeRefImage}
              />
            </DetailsFields>
            {preview}
          </div>
        )}

        {serverError && (
          <p role="alert" className="pt-8 text-accent">
            {serverError}
          </p>
        )}

        <div className={s.nav} data-in-sight={step === TYPE_STEP}>
          {step === TYPE_STEP ? (
            <TextLink href={initialUserId ? "/home" : "/"}>{tKit("cancel")}</TextLink>
          ) : (
            <button
              type="button"
              data-testid="shoot-back"
              onClick={() => goToStep(step - 1)}
              className={linkClass}
            >
              {t("back")}
            </button>
          )}
          {canAdvance ? (
            <Button
              key="next"
              type="button"
              size="lg"
              data-main
              data-testid="shoot-next"
              onClick={(e) => {
                // The step flips before the click's default action runs; the
                // distinct keys stop React reusing this node as the submit
                // button, and preventDefault stops any activation outright.
                e.preventDefault();
                // Nor may it go two steps on, or complain about an empty one.
                if (e.detail < 2) void handleNext();
              }}
            >
              {t("next")}
            </Button>
          ) : canPublishHere ? (
            // Publishing and uploading the photos can take a few seconds on a
            // phone connection: `pending` shows that it is working.
            <Button
              key="submit"
              type="submit"
              size="lg"
              data-main
              data-testid="shoot-submit"
              pending={isSubmitting}
            >
              {t("submit")}
            </Button>
          ) : null}
        </div>
        <p className={s.free} data-testid="shoot-free-note">
          {tHelp("freeNote")}
        </p>
      </form>
    </Section>
  );
}

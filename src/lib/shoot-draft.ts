import type { CreateShootInput } from "@/lib/validation/shoot";

// localStorage-backed autosave for the new-shoot wizard. This module is pure
// (storage is passed in, never touched globally) so the serialize/deserialize,
// "is this draft worth keeping?" and visitor-draft adoption rules can be
// unit-tested; the component owns the debounce, and the reference photos live
// in IndexedDB (src/lib/shoot-draft-photos.ts).

const HOUR = 3_600_000;

/** A visitor (no account yet) keeps one draft per device under this key. */
export const ANON_DRAFT_KEY = "rintakez:shoot-draft:anon";
/** A visitor's draft is kept, and adopted after sign-in, while younger than this. */
export const ANON_DRAFT_MAX_AGE_MS = 24 * HOUR;
/** How long the emailed code works (local and production otp_expiry: 3600 s). */
export const CODE_VALID_MS = HOUR;
/** Most reference photos a shoot (and so a draft) can carry. */
export const MAX_DRAFT_PHOTOS = 6;

// Type, where and when, details; visitors also have the account step.
const FORM_STEP_COUNT = 3;
const ACCOUNT_STEP = FORM_STEP_COUNT;

// The subset of the form that we persist. Reference photos are kept apart, in
// IndexedDB; the draft only counts them.
export const DRAFT_FIELDS = [
  "discipline",
  "type",
  "locationCity",
  "locationPostcode",
  "canton",
  "shootDate",
  "startTime",
  "durationHours",
  "title",
  "brief",
  "budgetUnclear",
  "budgetMinChf",
  "budgetMaxChf",
] as const;

type DraftField = (typeof DRAFT_FIELDS)[number];

export type ShootDraftValues = Partial<Pick<CreateShootInput, DraftField>>;

/** The visitor's account step: who the code goes to, and when it was sent. */
export type DraftAccount = {
  name: string;
  email: string;
  /** When a code was sent to `email`; null while none was. */
  codeSentAt: number | null;
};

/** The photographer the order is meant for, when it began on their profile. */
export type AskedPhotographer = { id: string; name: string };

export interface ShootDraft {
  values: ShootDraftValues;
  step: number;
  /** Epoch ms of the last save; 0 for drafts saved before this existed. */
  savedAt: number;
  /** Reference photos the draft had (they live in IndexedDB). */
  photoCount: number;
  /** Visitors only. */
  account?: DraftAccount;
  asked?: AskedPhotographer;
}

/** A draft before it is saved: `savedAt` is stamped when it is written. */
export type DraftContent = Omit<ShootDraft, "savedAt">;

/** The part of Storage the draft needs (localStorage in the browser). */
export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * localStorage that never throws: blocked storage (some private modes), a
 * full quota or the server render simply keep nothing.
 */
export function browserDraftStorage(): DraftStorage {
  let storage: Storage | null = null;
  try {
    storage = typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    storage = null;
  }
  return {
    getItem: (key) => {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      try {
        storage?.setItem(key, value);
      } catch {
        // Full or blocked: autosave is best-effort.
      }
    },
    removeItem: (key) => {
      try {
        storage?.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}

// Form-level defaults (see the useForm defaultValues). A value equal to its
// default doesn't count as user intent, so an untouched form never produces a
// draft on load.
const DEFAULTS: ShootDraftValues = { discipline: "photo", durationHours: 4, budgetUnclear: false };

export function draftKey(userId: string): string {
  return `rintakez:shoot-draft:${userId}`;
}

/** Keep only persistable fields, dropping undefined / NaN (empty inputs). */
export function pickDraftValues(
  values: Record<string, unknown>
): ShootDraftValues {
  const out: Record<string, unknown> = {};
  for (const field of DRAFT_FIELDS) {
    const value = values[field];
    if (value === undefined || value === null) continue;
    if (typeof value === "number" && Number.isNaN(value)) continue;
    out[field] = value;
  }
  return out as ShootDraftValues;
}

/**
 * A draft is "meaningful" once the user has entered something beyond the
 * form defaults — otherwise we'd persist (and later restore) an empty form the
 * instant the page loads.
 */
export function isMeaningfulDraft(values: Record<string, unknown>): boolean {
  return DRAFT_FIELDS.some((field) => {
    const value = values[field];
    if (value === undefined || value === null || value === "") return false;
    if (typeof value === "number" && Number.isNaN(value)) return false;
    const fallback = DEFAULTS[field as keyof ShootDraftValues];
    if (fallback !== undefined && value === fallback) return false;
    return true;
  });
}

export function serializeDraft(
  draft: Omit<ShootDraft, "values"> & { values: Record<string, unknown> }
): string {
  return JSON.stringify({
    values: pickDraftValues(draft.values),
    step: draft.step,
    savedAt: draft.savedAt,
    photoCount: draft.photoCount,
    ...(draft.account ? { account: draft.account } : {}),
    ...(draft.asked ? { asked: draft.asked } : {}),
  });
}

function parseAccount(raw: unknown): DraftAccount | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { name, email, codeSentAt } = raw as Record<string, unknown>;
  if (typeof name !== "string" || typeof email !== "string") return undefined;
  if (codeSentAt !== null && (typeof codeSentAt !== "number" || !Number.isFinite(codeSentAt))) {
    return undefined;
  }
  return { name, email, codeSentAt };
}

function parseAsked(raw: unknown): AskedPhotographer | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { id, name } = raw as Record<string, unknown>;
  return typeof id === "string" && id && typeof name === "string" && name
    ? { id, name }
    : undefined;
}

/** Parse a stored draft. Returns null (never throws) for missing/bad data. */
export function deserializeDraft(raw: string | null): ShootDraft | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  const rawValues =
    record.values && typeof record.values === "object"
      ? (record.values as Record<string, unknown>)
      : {};
  const { step, savedAt, photoCount } = record;
  const draft: ShootDraft = {
    values: pickDraftValues(rawValues),
    step:
      typeof step === "number" && Number.isInteger(step) && step >= 0 && step <= ACCOUNT_STEP
        ? step
        : 0,
    savedAt: typeof savedAt === "number" && Number.isFinite(savedAt) && savedAt > 0 ? savedAt : 0,
    photoCount:
      typeof photoCount === "number" &&
      Number.isInteger(photoCount) &&
      photoCount >= 0 &&
      photoCount <= MAX_DRAFT_PHOTOS
        ? photoCount
        : 0,
  };
  const account = parseAccount(record.account);
  if (account) draft.account = account;
  const asked = parseAsked(record.asked);
  if (asked) draft.asked = asked;
  return draft;
}

function readMeaningful(storage: DraftStorage, key: string): ShootDraft | null {
  const draft = deserializeDraft(storage.getItem(key));
  return draft && isMeaningfulDraft(draft.values) ? draft : null;
}

/**
 * The visitor's draft if it is younger than 24 hours. An older (or empty)
 * one is removed: it is neither restored nor adopted.
 */
export function readAnonDraft(storage: DraftStorage, now: number): ShootDraft | null {
  const draft = readMeaningful(storage, ANON_DRAFT_KEY);
  if (draft && now - draft.savedAt < ANON_DRAFT_MAX_AGE_MS) return draft;
  storage.removeItem(ANON_DRAFT_KEY);
  return null;
}

/**
 * After sign-in (reload after the email code, back from Google): move the
 * visitor's draft to the user's key. Adopted only when it is younger than 24
 * hours and newer than the user's own draft, if there is one (a draft from
 * before `savedAt` existed counts as oldest): the order just typed is the
 * one the client came back for. The anon key is removed in every case.
 * Returns the adopted draft, or null when nothing was adopted.
 */
export function adoptAnonDraft(
  storage: DraftStorage,
  userKey: string,
  now: number
): ShootDraft | null {
  const anon = readAnonDraft(storage, now);
  storage.removeItem(ANON_DRAFT_KEY);
  if (!anon) return null;
  const own = readMeaningful(storage, userKey);
  if (own && own.savedAt >= anon.savedAt) return null;
  // The name and email were for the code step only; a user's key never
  // keeps them. savedAt stays: adopting is not an edit.
  const adopted: ShootDraft = {
    values: anon.values,
    step: anon.step,
    savedAt: anon.savedAt,
    photoCount: anon.photoCount,
    ...(anon.asked ? { asked: anon.asked } : {}),
  };
  storage.setItem(userKey, serializeDraft(adopted));
  return adopted;
}

export type OpenedDraft = {
  /** Where this form's draft lives from now on. */
  key: string;
  draft: ShootDraft | null;
  /** True when a visitor's draft was just moved to the user's key. */
  adopted: boolean;
  /** When it was opened (the account step's countdown starts from here). */
  openedAt: number;
};

/** The draft the form opens with, for a visitor (`userKey` null) or a user. */
export function openDraft(
  storage: DraftStorage,
  userKey: string | null,
  now: number = Date.now()
): OpenedDraft {
  if (userKey === null) {
    return {
      key: ANON_DRAFT_KEY,
      draft: readAnonDraft(storage, now),
      adopted: false,
      openedAt: now,
    };
  }
  const adopted = adoptAnonDraft(storage, userKey, now);
  return {
    key: userKey,
    draft: adopted ?? readMeaningful(storage, userKey),
    adopted: adopted !== null,
    openedAt: now,
  };
}

/**
 * What counts as an edit: the order, its photos, who is asked, and the name
 * and email on the account step. Not the step (a restored draft may open on another one)
 * nor when a code was sent.
 */
function sameContent(stored: ShootDraft, next: DraftContent): boolean {
  if (stored.photoCount !== next.photoCount) return false;
  if (stored.asked?.id !== next.asked?.id) return false;
  if ((stored.account?.name ?? "") !== (next.account?.name ?? "")) return false;
  if ((stored.account?.email ?? "") !== (next.account?.email ?? "")) return false;
  const values = pickDraftValues(next.values);
  return DRAFT_FIELDS.every((field) => stored.values[field] === values[field]);
}

/**
 * Best-effort save: an untouched form is never stored; storage errors are
 * ignored. `savedAt` is the time of the last real edit: saving the same
 * order again (the form re-renders after a restore) keeps the stored time,
 * so a visitor's draft still expires 24 h after it was last changed.
 */
export function writeDraft(
  storage: DraftStorage,
  key: string,
  draft: DraftContent,
  now: number = Date.now()
): void {
  if (!isMeaningfulDraft(draft.values)) return;
  try {
    const stored = deserializeDraft(storage.getItem(key));
    const savedAt =
      stored && stored.savedAt > 0 && sameContent(stored, draft) ? stored.savedAt : now;
    storage.setItem(key, serializeDraft({ ...draft, savedAt }));
  } catch {
    // Storage full or blocked (private mode): autosave is best-effort.
  }
}

/** When the code was sent, while it still works (less than 1 hour); else null. */
export function pendingCodeSentAt(
  account: DraftAccount | undefined,
  now: number
): number | null {
  const sentAt = account?.codeSentAt ?? null;
  return sentAt !== null && now - sentAt < CODE_VALID_MS ? sentAt : null;
}

/**
 * The step a restored draft opens on. An account that still owes its first
 * password goes straight back to that step; a signed-in client (no account
 * step, e.g. back from Google) lands on the details step, ready to publish.
 */
export function openingStep(
  savedStep: number,
  { hasAccountStep, needsPassword }: { hasAccountStep: boolean; needsPassword: boolean }
): number {
  if (needsPassword) return ACCOUNT_STEP;
  return Math.min(savedStep, hasAccountStep ? ACCOUNT_STEP : FORM_STEP_COUNT - 1);
}

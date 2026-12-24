import { describe, expect, it } from "vitest";
import {
  ANON_DRAFT_KEY,
  adoptAnonDraft,
  browserDraftStorage,
  draftKey,
  deserializeDraft,
  isMeaningfulDraft,
  openDraft,
  openingStep,
  pendingCodeSentAt,
  pickDraftValues,
  readAnonDraft,
  serializeDraft,
  writeDraft,
  type ShootDraft,
} from "./shoot-draft";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);

/** In-memory stand-in for localStorage. */
function fakeStorage(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

/** The draft as adopted into a user's key: the account step stays behind. */
function withoutAccount(d: ShootDraft): ShootDraft {
  return { values: d.values, step: d.step, savedAt: d.savedAt, photoCount: d.photoCount };
}

function draft(overrides: Partial<ShootDraft> = {}): ShootDraft {
  return {
    values: { type: "wedding", locationCity: "Bern", title: "Hochzeit" },
    step: 3,
    savedAt: NOW,
    photoCount: 1,
    account: { name: "Anna", email: "anna@example.ch", codeSentAt: NOW - 60_000 },
    ...overrides,
  };
}

describe("draftKey", () => {
  it("namespaces the key per user id", () => {
    expect(draftKey("abc-123")).toBe("rintakez:shoot-draft:abc-123");
  });
});

describe("budgetUnclear in drafts", () => {
  it("persists budgetUnclear but an untouched false is not a draft", () => {
    expect(pickDraftValues({ budgetUnclear: true })).toEqual({ budgetUnclear: true });
    expect(isMeaningfulDraft({ budgetUnclear: false })).toBe(false);
    expect(isMeaningfulDraft({ budgetUnclear: true })).toBe(true);
  });
});

describe("pickDraftValues", () => {
  it("keeps only persistable fields and drops unknown keys", () => {
    const picked = pickDraftValues({
      title: "Wedding",
      locationCity: "Zürich",
      // not part of the draft schema — must be dropped
      refImages: [{ file: {}, url: "blob:x" }],
      somethingElse: 42,
    } as Record<string, unknown>);
    expect(picked).toEqual({ title: "Wedding", locationCity: "Zürich" });
  });

  it("drops undefined and NaN numeric fields (empty number inputs)", () => {
    const picked = pickDraftValues({
      title: "Shoot",
      budgetMinChf: Number.NaN,
      budgetMaxChf: undefined,
      durationHours: 6,
    } as Record<string, unknown>);
    expect(picked).toEqual({ title: "Shoot", durationHours: 6 });
  });
});

describe("isMeaningfulDraft", () => {
  it("returns false for an all-default draft (untouched form)", () => {
    expect(isMeaningfulDraft({ discipline: "photo", durationHours: 4 })).toBe(
      false
    );
  });

  it("returns false for an empty object", () => {
    expect(isMeaningfulDraft({})).toBe(false);
  });

  it("returns true once the user picks a shoot type", () => {
    expect(
      isMeaningfulDraft({ discipline: "photo", durationHours: 4, type: "wedding" })
    ).toBe(true);
  });

  it("returns true once a text field has content", () => {
    expect(
      isMeaningfulDraft({ discipline: "photo", durationHours: 4, locationCity: "Bern" })
    ).toBe(true);
  });

  it("returns true when a default field is changed away from its default", () => {
    expect(
      isMeaningfulDraft({ discipline: "video", durationHours: 4 })
    ).toBe(true);
    expect(
      isMeaningfulDraft({ discipline: "photo", durationHours: 8 })
    ).toBe(true);
  });

  it("treats empty strings as not meaningful", () => {
    expect(
      isMeaningfulDraft({ discipline: "photo", durationHours: 4, title: "" })
    ).toBe(false);
  });
});

describe("serializeDraft / deserializeDraft round-trip", () => {
  it("round-trips values, step, time, photo count and the account step", () => {
    const saved = draft();
    expect(deserializeDraft(serializeDraft(saved))).toEqual(saved);
  });

  it("remembers which photographer was meant, also for the account it moves to", () => {
    const asked = { id: "p1", name: "Jonas Frei" };
    expect(deserializeDraft(serializeDraft(draft({ asked })))?.asked).toEqual(asked);
    const storage = fakeStorage({ [ANON_DRAFT_KEY]: serializeDraft(draft({ asked })) });
    expect(adoptAnonDraft(storage, draftKey("u1"), NOW)?.asked).toEqual(asked);
    const broken = JSON.stringify({ values: { type: "wedding" }, asked: { id: 7 } });
    expect(deserializeDraft(broken)?.asked).toBeUndefined();
  });

  it("keeps only persistable values on the way out", () => {
    const raw = serializeDraft({
      values: { title: "Wedding", refImages: [], budgetMinChf: Number.NaN } as Record<string, unknown>,
      step: 1,
      savedAt: NOW,
      photoCount: 0,
    });
    expect(deserializeDraft(raw)).toEqual({
      values: { title: "Wedding" },
      step: 1,
      savedAt: NOW,
      photoCount: 0,
    });
  });

  it("reads an old payload (no savedAt, budgetUnclear or photoCount) as a valid draft", () => {
    const raw = JSON.stringify({
      values: { discipline: "photo", type: "portrait", locationCity: "Chur", title: "Alt" },
      step: 2,
    });
    expect(deserializeDraft(raw)).toEqual({
      values: { discipline: "photo", type: "portrait", locationCity: "Chur", title: "Alt" },
      step: 2,
      savedAt: 0,
      photoCount: 0,
    });
  });

  it("returns null for null / empty input", () => {
    expect(deserializeDraft(null)).toBeNull();
    expect(deserializeDraft("")).toBeNull();
  });

  it("returns null (never throws) for malformed JSON", () => {
    expect(deserializeDraft("{not json")).toBeNull();
  });

  it("returns null for a non-object payload", () => {
    expect(deserializeDraft("42")).toBeNull();
    expect(deserializeDraft("null")).toBeNull();
  });

  it("clamps an out-of-range or missing step to 0; the account step (3) is a step", () => {
    const at = (step: unknown) =>
      deserializeDraft(JSON.stringify({ values: { title: "x" }, step }))?.step;
    expect(at(undefined)).toBe(0);
    expect(at(99)).toBe(0);
    expect(at(4)).toBe(0);
    expect(at(-1)).toBe(0);
    expect(at(1.5)).toBe(0);
    expect(at(3)).toBe(3);
  });

  it("drops a broken photo count, time or account part instead of failing", () => {
    const parsed = deserializeDraft(
      JSON.stringify({
        values: { title: "x" },
        step: 1,
        savedAt: "yesterday",
        photoCount: 7,
        account: { name: "Anna", email: 42, codeSentAt: null },
      })
    );
    expect(parsed).toEqual({ values: { title: "x" }, step: 1, savedAt: 0, photoCount: 0 });
    expect(
      deserializeDraft(JSON.stringify({ values: {}, step: 0, photoCount: -1 }))?.photoCount
    ).toBe(0);
    expect(
      deserializeDraft(
        JSON.stringify({ values: {}, step: 0, account: { name: "A", email: "a@b.ch", codeSentAt: "x" } })
      )?.account
    ).toBeUndefined();
  });

  it("ignores unknown persisted keys on the way back in", () => {
    const raw = JSON.stringify({
      values: { title: "x", hacked: true },
      step: 2,
    });
    expect(deserializeDraft(raw)?.values).toEqual({ title: "x" });
  });
});

describe("adoptAnonDraft", () => {
  const userKey = draftKey("user-1");

  it("adopts a 23 h old visitor draft when the user has none: writes the user key, removes the anon key", () => {
    const anon = draft({ savedAt: NOW - 23 * HOUR });
    const storage = fakeStorage({ [ANON_DRAFT_KEY]: serializeDraft(anon) });

    expect(adoptAnonDraft(storage, userKey, NOW)).toEqual(withoutAccount(anon));
    expect(deserializeDraft(storage.getItem(userKey))).toEqual(withoutAccount(anon));
    expect(storage.getItem(ANON_DRAFT_KEY)).toBeNull();
  });

  // The visitor's name and email were only for the code step; a signed-in
  // user's key never keeps them (a shared device, another account).
  it("drops the account step's name and email when adopting", () => {
    const anon = draft({ savedAt: NOW - HOUR });
    const storage = fakeStorage({ [ANON_DRAFT_KEY]: serializeDraft(anon) });

    const adopted = adoptAnonDraft(storage, userKey, NOW);
    expect(adopted).not.toHaveProperty("account");
    expect(storage.getItem(userKey)).not.toContain("anna@example.ch");
    expect(deserializeDraft(storage.getItem(userKey))).not.toHaveProperty("account");
    // Adopting is not an edit: the time of the visitor's last change stays.
    expect(adopted?.savedAt).toBe(NOW - HOUR);
  });

  it("drops a 25 h old visitor draft and adopts nothing", () => {
    const storage = fakeStorage({
      [ANON_DRAFT_KEY]: serializeDraft(draft({ savedAt: NOW - 25 * HOUR })),
    });

    expect(adoptAnonDraft(storage, userKey, NOW)).toBeNull();
    expect(storage.getItem(ANON_DRAFT_KEY)).toBeNull();
    expect(storage.getItem(userKey)).toBeNull();
  });

  it("keeps the user's own draft when it is newer, and removes the anon key", () => {
    const own = serializeDraft(
      draft({
        values: { type: "event", title: "Eigener Entwurf" },
        step: 1,
        savedAt: NOW - HOUR,
        account: undefined,
      })
    );
    const storage = fakeStorage({
      [userKey]: own,
      [ANON_DRAFT_KEY]: serializeDraft(draft({ savedAt: NOW - 2 * HOUR })),
    });

    expect(adoptAnonDraft(storage, userKey, NOW)).toBeNull();
    expect(storage.getItem(userKey)).toBe(own);
    expect(storage.getItem(ANON_DRAFT_KEY)).toBeNull();
  });

  // Ruling R12: a client who just typed an order as a visitor and comes back
  // from Google must get that order, not an older draft left on the device.
  it("adopts a newer visitor draft over the user's older one", () => {
    const anon = draft({ savedAt: NOW - HOUR });
    const storage = fakeStorage({
      [userKey]: serializeDraft(
        draft({ values: { type: "event", title: "Alter Entwurf" }, savedAt: NOW - 3 * HOUR })
      ),
      [ANON_DRAFT_KEY]: serializeDraft(anon),
    });

    expect(adoptAnonDraft(storage, userKey, NOW)).toEqual(withoutAccount(anon));
    expect(deserializeDraft(storage.getItem(userKey))).toEqual(withoutAccount(anon));
    expect(storage.getItem(ANON_DRAFT_KEY)).toBeNull();
  });

  it("a user draft from before drafts had a time (savedAt 0) loses to a visitor draft", () => {
    const anon = draft({ savedAt: NOW - 20 * HOUR });
    const storage = fakeStorage({
      [userKey]: JSON.stringify({ values: { type: "event", title: "Uralt" }, step: 1 }),
      [ANON_DRAFT_KEY]: serializeDraft(anon),
    });

    expect(adoptAnonDraft(storage, userKey, NOW)).toEqual(withoutAccount(anon));
    expect(deserializeDraft(storage.getItem(userKey))).toEqual(withoutAccount(anon));
  });

  it("a visitor draft older than 24 h never wins, even over an older user draft", () => {
    const own = serializeDraft(draft({ savedAt: NOW - 30 * HOUR, account: undefined }));
    const storage = fakeStorage({
      [userKey]: own,
      [ANON_DRAFT_KEY]: serializeDraft(draft({ savedAt: NOW - 25 * HOUR })),
    });

    expect(adoptAnonDraft(storage, userKey, NOW)).toBeNull();
    expect(storage.getItem(userKey)).toBe(own);
    expect(storage.getItem(ANON_DRAFT_KEY)).toBeNull();
  });

  it("adopts over an untouched (all-default) user draft", () => {
    const anon = draft({ savedAt: NOW - HOUR });
    const storage = fakeStorage({
      [userKey]: serializeDraft({ values: { discipline: "photo" }, step: 0, savedAt: 0, photoCount: 0 }),
      [ANON_DRAFT_KEY]: serializeDraft(anon),
    });

    expect(adoptAnonDraft(storage, userKey, NOW)).toEqual(withoutAccount(anon));
    expect(deserializeDraft(storage.getItem(userKey))).toEqual(withoutAccount(anon));
  });

  it("does nothing without a visitor draft", () => {
    const storage = fakeStorage();
    expect(adoptAnonDraft(storage, userKey, NOW)).toBeNull();
    expect(storage.map.size).toBe(0);
  });
});

describe("readAnonDraft", () => {
  it("returns a visitor draft younger than 24 h", () => {
    const anon = draft({ savedAt: NOW - 23 * HOUR });
    const storage = fakeStorage({ [ANON_DRAFT_KEY]: serializeDraft(anon) });
    expect(readAnonDraft(storage, NOW)).toEqual(anon);
    expect(storage.getItem(ANON_DRAFT_KEY)).not.toBeNull();
  });

  it("removes a visitor draft older than 24 h (or one from before drafts had a time)", () => {
    const stale = fakeStorage({
      [ANON_DRAFT_KEY]: serializeDraft(draft({ savedAt: NOW - 25 * HOUR })),
    });
    expect(readAnonDraft(stale, NOW)).toBeNull();
    expect(stale.getItem(ANON_DRAFT_KEY)).toBeNull();

    const old = fakeStorage({
      [ANON_DRAFT_KEY]: JSON.stringify({ values: { type: "wedding" }, step: 1 }),
    });
    expect(readAnonDraft(old, NOW)).toBeNull();
    expect(old.getItem(ANON_DRAFT_KEY)).toBeNull();
  });
});

describe("pendingCodeSentAt", () => {
  const account = (codeSentAt: number | null) => ({ name: "Anna", email: "a@b.ch", codeSentAt });

  it("returns when the code was sent while it is less than 1 hour old", () => {
    expect(pendingCodeSentAt(account(NOW - 59 * 60_000), NOW)).toBe(NOW - 59 * 60_000);
  });

  it("returns null for an expired code, no code or no account part", () => {
    expect(pendingCodeSentAt(account(NOW - 61 * 60_000), NOW)).toBeNull();
    expect(pendingCodeSentAt(account(null), NOW)).toBeNull();
    expect(pendingCodeSentAt(undefined, NOW)).toBeNull();
  });
});

describe("openingStep", () => {
  it("opens the details step (3rd) for a client back from Google: the account step is gone", () => {
    expect(openingStep(3, { hasAccountStep: false, needsPassword: false })).toBe(2);
  });

  it("reopens the account step (password) while the account still owes its first password", () => {
    expect(openingStep(3, { hasAccountStep: true, needsPassword: true })).toBe(3);
    expect(openingStep(1, { hasAccountStep: true, needsPassword: true })).toBe(3);
  });

  it("keeps a visitor where they were, the account step included", () => {
    expect(openingStep(3, { hasAccountStep: true, needsPassword: false })).toBe(3);
    expect(openingStep(1, { hasAccountStep: true, needsPassword: false })).toBe(1);
    expect(openingStep(0, { hasAccountStep: false, needsPassword: false })).toBe(0);
  });
});

describe("openDraft", () => {
  it("a visitor opens the anon draft", () => {
    const anon = draft({ savedAt: NOW - HOUR });
    const storage = fakeStorage({ [ANON_DRAFT_KEY]: serializeDraft(anon) });
    expect(openDraft(storage, null, NOW)).toEqual({
      key: ANON_DRAFT_KEY,
      draft: anon,
      adopted: false,
      openedAt: NOW,
    });
  });

  it("a signed-in client adopts the anon draft under their own key", () => {
    const anon = draft({ savedAt: NOW - HOUR });
    const storage = fakeStorage({ [ANON_DRAFT_KEY]: serializeDraft(anon) });
    expect(openDraft(storage, draftKey("u-1"), NOW)).toEqual({
      key: draftKey("u-1"),
      draft: withoutAccount(anon),
      adopted: true,
      openedAt: NOW,
    });
  });

  it("a signed-in client with no visitor draft opens their own", () => {
    const own = draft({ account: undefined, step: 1 });
    const storage = fakeStorage({ [draftKey("u-1")]: serializeDraft(own) });
    expect(openDraft(storage, draftKey("u-1"), NOW)).toEqual({
      key: draftKey("u-1"),
      draft: own,
      adopted: false,
      openedAt: NOW,
    });
  });

  it("an untouched draft opens as nothing", () => {
    const storage = fakeStorage({
      [draftKey("u-1")]: serializeDraft({ values: {}, step: 0, savedAt: NOW, photoCount: 0 }),
    });
    expect(openDraft(storage, draftKey("u-1"), NOW).draft).toBeNull();
  });
});

describe("writeDraft", () => {
  it("writes a meaningful draft stamped with the save time, and skips an untouched one", () => {
    const storage = fakeStorage();
    writeDraft(storage, "k", draft({ savedAt: 1 }), NOW);
    expect(deserializeDraft(storage.getItem("k"))).toEqual(draft({ savedAt: NOW }));

    writeDraft(storage, "k2", { values: { discipline: "photo" }, step: 0, photoCount: 0 }, NOW);
    expect(storage.getItem("k2")).toBeNull();
  });

  // The 24 h limit on a visitor's draft (name, email, photos on a shared
  // device) and "the newer draft wins" both read savedAt as "last edited".
  // Opening a draft re-renders the form, which saves it again: that must not
  // count as an edit.
  it("saving the same order again keeps the time of the last real edit", () => {
    const storage = fakeStorage();
    writeDraft(storage, ANON_DRAFT_KEY, draft(), NOW - 20 * HOUR);
    // Restored 20 h later: the same content, another step (clamped on open)
    // and a code send time that has run out are not edits.
    writeDraft(
      storage,
      ANON_DRAFT_KEY,
      draft({ step: 2, account: { name: "Anna", email: "anna@example.ch", codeSentAt: null } }),
      NOW
    );
    expect(deserializeDraft(storage.getItem(ANON_DRAFT_KEY))?.savedAt).toBe(NOW - 20 * HOUR);
    expect(deserializeDraft(storage.getItem(ANON_DRAFT_KEY))?.step).toBe(2);
    // So it still expires 24 h after the last edit.
    expect(readAnonDraft(storage, NOW + 4 * HOUR + 1)).toBeNull();
  });

  it("a real edit (order, photos, name or email) stamps the save time", () => {
    const edits: Array<Partial<ShootDraft>> = [
      { values: { type: "wedding", locationCity: "Thun", title: "Hochzeit" } },
      { photoCount: 2 },
      { account: { name: "Anna Muster", email: "anna@example.ch", codeSentAt: NOW - 60_000 } },
      { account: { name: "Anna", email: "anna@example.com", codeSentAt: NOW - 60_000 } },
    ];
    for (const edit of edits) {
      const storage = fakeStorage();
      writeDraft(storage, "k", draft(), NOW - HOUR);
      writeDraft(storage, "k", draft(edit), NOW);
      expect(deserializeDraft(storage.getItem("k"))?.savedAt, JSON.stringify(edit)).toBe(NOW);
    }
  });

  it("a draft from before drafts had a time gets one at its next save", () => {
    const storage = fakeStorage({ k: JSON.stringify({ values: draft().values, step: 1 }) });
    writeDraft(storage, "k", { values: draft().values, step: 1, photoCount: 0 }, NOW);
    expect(deserializeDraft(storage.getItem("k"))?.savedAt).toBe(NOW);
  });

  it("never throws when storage is full or blocked", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    };
    expect(() => writeDraft(storage, "k", draft())).not.toThrow();
  });
});

describe("browserDraftStorage", () => {
  it("without localStorage (server render) keeps nothing and never throws", () => {
    const storage = browserDraftStorage();
    expect(() => storage.setItem("k", "v")).not.toThrow();
    expect(storage.getItem("k")).toBeNull();
    expect(() => storage.removeItem("k")).not.toThrow();
  });
});

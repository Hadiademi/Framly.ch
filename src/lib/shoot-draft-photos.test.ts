import { afterEach, describe, expect, it, vi } from "vitest";
import { ANON_DRAFT_KEY, draftKey, serializeDraft, type ShootDraft } from "./shoot-draft";
import {
  createDraftPhotoSaver,
  createIdbPhotoStore,
  dropDraft,
  openDraftPhotos,
  saveDraftNow,
  type PhotoStore,
} from "./shoot-draft-photos";

const USER_KEY = draftKey("u-1");

/** In-memory PhotoStore that records every call. */
function fakePhotoStore(initial: Record<string, File[]> = {}) {
  const data = new Map(Object.entries(initial));
  const calls: string[] = [];
  const store: PhotoStore = {
    async save(key, files) {
      calls.push(`save ${key} ${files.length}`);
      data.set(key, files.map((f, i) => (f instanceof File ? f : new File([f], `p${i}.jpg`))));
      return true;
    },
    async load(key) {
      calls.push(`load ${key}`);
      return data.get(key) ?? null;
    },
    async move(from, to) {
      calls.push(`move ${from} ${to}`);
      const files = data.get(from);
      if (files) data.set(to, files);
      else data.delete(to);
      data.delete(from);
    },
    async clear(key) {
      calls.push(`clear ${key}`);
      data.delete(key);
    },
  };
  return { store, data, calls };
}

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const photo = (name = "a.jpg") => new File([new Uint8Array([1, 2, 3])], name, { type: "image/jpeg" });

function draft(photoCount: number): ShootDraft {
  return { values: { type: "wedding", title: "Hochzeit" }, step: 2, savedAt: Date.now(), photoCount };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createIdbPhotoStore without IndexedDB (server render, private mode)", () => {
  it("falls back to no-ops: save is false, load is null", async () => {
    // Node has no indexedDB global, like the server render.
    const store = createIdbPhotoStore();
    expect(await store.save("k", [photo()])).toBe(false);
    expect(await store.load("k")).toBeNull();
    await expect(store.move("a", "b")).resolves.toBeUndefined();
    await expect(store.clear("k")).resolves.toBeUndefined();
  });

  it("falls back when opening the database fails", async () => {
    const open = vi.fn(() => {
      const request: Record<string, unknown> = {};
      setTimeout(() => (request.onerror as () => void)?.(), 0);
      return request;
    });
    const store = createIdbPhotoStore({ open } as unknown as IDBFactory);
    expect(await store.save("k", [photo()])).toBe(false);
    expect(await store.load("k")).toBeNull();
    await store.move("a", "b");
    await store.clear("k");
    // A refused database is not asked again for every photo.
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("falls back when opening the database throws", async () => {
    const store = createIdbPhotoStore({
      open: () => {
        throw new DOMException("denied", "SecurityError");
      },
    } as unknown as IDBFactory);
    expect(await store.save("k", [photo()])).toBe(false);
    expect(await store.load("k")).toBeNull();
  });
});

describe("openDraftPhotos", () => {
  it("moves the visitor's photos along with an adopted draft, then loads them", async () => {
    const files = [photo()];
    const { store, calls } = fakePhotoStore({ [ANON_DRAFT_KEY]: files });

    const result = await openDraftPhotos(store, {
      key: USER_KEY,
      draft: draft(1),
      adopted: true,
    });

    expect(calls).toEqual([`move ${ANON_DRAFT_KEY} ${USER_KEY}`, `load ${USER_KEY}`]);
    expect(result).toEqual({ files, lost: false });
  });

  it("an adopted draft's photos replace the photos of the older user draft", async () => {
    const visitorPhotos = [photo("new.jpg")];
    const { store, data } = fakePhotoStore({
      [ANON_DRAFT_KEY]: visitorPhotos,
      [USER_KEY]: [photo("old-1.jpg"), photo("old-2.jpg")],
    });

    const result = await openDraftPhotos(store, { key: USER_KEY, draft: draft(1), adopted: true });

    expect(result.files).toEqual(visitorPhotos);
    expect(data.get(USER_KEY)).toEqual(visitorPhotos);
    expect(data.has(ANON_DRAFT_KEY)).toBe(false);
  });

  it("an adopted draft without photos leaves none of the older user draft's photos behind", async () => {
    const { store, data } = fakePhotoStore({ [USER_KEY]: [photo("old.jpg")] });

    const result = await openDraftPhotos(store, { key: USER_KEY, draft: draft(0), adopted: true });

    expect(result).toEqual({ files: [], lost: false });
    expect(data.has(USER_KEY)).toBe(false);
  });

  it("drops the visitor's photos when a signed-in user keeps their own draft", async () => {
    const own = [photo("own.jpg")];
    const { store, data, calls } = fakePhotoStore({
      [ANON_DRAFT_KEY]: [photo()],
      [USER_KEY]: own,
    });

    const result = await openDraftPhotos(store, { key: USER_KEY, draft: draft(1), adopted: false });

    expect(calls).toEqual([`clear ${ANON_DRAFT_KEY}`, `load ${USER_KEY}`]);
    expect(data.has(ANON_DRAFT_KEY)).toBe(false);
    expect(result.files).toEqual(own);
  });

  it("a visitor loads the photos of their own draft", async () => {
    const files = [photo()];
    const { store, calls } = fakePhotoStore({ [ANON_DRAFT_KEY]: files });

    const result = await openDraftPhotos(store, { key: ANON_DRAFT_KEY, draft: draft(1), adopted: false });

    expect(calls).toEqual([`load ${ANON_DRAFT_KEY}`]);
    expect(result).toEqual({ files, lost: false });
  });

  it("drops a visitor's photos left without a draft (expired or discarded)", async () => {
    const { store, data } = fakePhotoStore({ [ANON_DRAFT_KEY]: [photo()] });

    const result = await openDraftPhotos(store, { key: ANON_DRAFT_KEY, draft: null, adopted: false });

    expect(data.has(ANON_DRAFT_KEY)).toBe(false);
    expect(result).toEqual({ files: [], lost: false });
  });

  it("says the photos are lost when the draft had some and none came back", async () => {
    const { store } = fakePhotoStore();
    expect(
      await openDraftPhotos(store, { key: ANON_DRAFT_KEY, draft: draft(2), adopted: false })
    ).toEqual({ files: [], lost: true });
    expect(
      await openDraftPhotos(createIdbPhotoStore(), { key: ANON_DRAFT_KEY, draft: draft(1), adopted: false })
    ).toEqual({ files: [], lost: true });
  });

  it("does not look for photos when the draft had none", async () => {
    const { store, calls } = fakePhotoStore({ [ANON_DRAFT_KEY]: [photo()] });
    const result = await openDraftPhotos(store, { key: ANON_DRAFT_KEY, draft: draft(0), adopted: false });
    expect(calls).toEqual([]);
    expect(result).toEqual({ files: [], lost: false });
  });

  it("never restores more than 6 photos", async () => {
    const many = Array.from({ length: 8 }, (_, i) => photo(`${i}.jpg`));
    const { store } = fakePhotoStore({ [ANON_DRAFT_KEY]: many });
    const result = await openDraftPhotos(store, { key: ANON_DRAFT_KEY, draft: draft(8), adopted: false });
    expect(result.files).toHaveLength(6);
  });
});

describe("createDraftPhotoSaver", () => {
  it("downscales each photo once, however often the list is saved", async () => {
    const { store } = fakePhotoStore();
    const shrink = vi.fn(async (file: File) => new Blob([await file.arrayBuffer()]));
    const saver = createDraftPhotoSaver(store, shrink);
    const [a, b] = [photo("a.jpg"), photo("b.jpg")];

    await saver.save(() => "k", [a]);
    await saver.save(() => "k", [a, b]);
    await saver.small(a);

    expect(shrink).toHaveBeenCalledTimes(2);
  });

  it("does not downscale restored photos again (they were stored small)", async () => {
    const { store } = fakePhotoStore();
    const shrink = vi.fn(async (file: File) => file);
    const saver = createDraftPhotoSaver(store, shrink);
    const restored = photo();

    saver.keep([restored]);
    expect(await saver.small(restored)).toBe(restored);
    expect(shrink).not.toHaveBeenCalled();
  });

  it("only the newest list is stored when an older save is still downscaling", async () => {
    const { store, data, calls } = fakePhotoStore();
    let release!: () => void;
    const slow = new Promise<void>((resolve) => (release = resolve));
    const first = photo("first.jpg");
    const saver = createDraftPhotoSaver(store, async (file) => {
      if (file === first) await slow;
      return file;
    });

    const older = saver.save(() => "k", [first]);
    const newer = saver.save(() => "k", []);
    expect(await newer).toBe(true);
    release();
    expect(await older).toBe(false);
    expect(calls).toEqual(["save k 0"]);
    expect(data.get("k")).toEqual([]);
  });

  it("stores under the key that is current once the photos are ready", async () => {
    const { store, data } = fakePhotoStore();
    let key = ANON_DRAFT_KEY;
    let release!: () => void;
    const slow = new Promise<void>((resolve) => (release = resolve));
    const saver = createDraftPhotoSaver(store, async (file) => {
      await slow;
      return file;
    });

    const saving = saver.save(() => key, [photo()]);
    key = USER_KEY; // signed in while the photo was being downscaled
    release();
    await saving;
    expect(data.has(USER_KEY)).toBe(true);
    expect(data.has(ANON_DRAFT_KEY)).toBe(false);
  });

  it("a failing downscale is a failed save, never a thrown error", async () => {
    const { store } = fakePhotoStore();
    const saver = createDraftPhotoSaver(store, async () => {
      throw new Error("decode failed");
    });
    expect(await saver.save(() => "k", [photo()])).toBe(false);
  });
});

describe("dropDraft (published or discarded)", () => {
  it("removes the draft and its photos under the form's key and the visitor's key", async () => {
    const storage = fakeStorage();
    storage.setItem(USER_KEY, "x");
    storage.setItem(ANON_DRAFT_KEY, "y");
    storage.setItem(draftKey("someone-else"), "z");
    const { store, data } = fakePhotoStore({ [USER_KEY]: [photo()], [ANON_DRAFT_KEY]: [photo()] });

    await dropDraft(storage, createDraftPhotoSaver(store, async (f) => f), USER_KEY);

    expect([...storage.map.keys()]).toEqual([draftKey("someone-else")]);
    expect(data.size).toBe(0);
  });

  it("a photo save still downscaling does not bring the photos back", async () => {
    const { store, data } = fakePhotoStore();
    let release!: () => void;
    const slow = new Promise<void>((resolve) => (release = resolve));
    const saver = createDraftPhotoSaver(store, async (file) => {
      await slow;
      return file;
    });

    const saving = saver.save(() => USER_KEY, [photo()]);
    await dropDraft(fakeStorage(), saver, USER_KEY);
    release();
    expect(await saving).toBe(false);
    expect(data.has(USER_KEY)).toBe(false);
  });
});

describe("saveDraftNow (before leaving for Google)", () => {
  it("stores the draft text and photos at once, without waiting for the autosave delay", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const { store, data } = fakePhotoStore();
    const saver = createDraftPhotoSaver(store, async (file) => file);
    const files = [photo()];

    await saveDraftNow(storage, saver, ANON_DRAFT_KEY, draft(1), files);

    // No timer was advanced: both are already stored.
    expect(vi.getTimerCount()).toBe(0);
    expect(storage.getItem(ANON_DRAFT_KEY)).toBe(serializeDraft(draft(1)));
    expect(data.get(ANON_DRAFT_KEY)).toEqual(files);
  });
});

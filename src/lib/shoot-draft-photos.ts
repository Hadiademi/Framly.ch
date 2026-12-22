import {
  ANON_DRAFT_KEY,
  MAX_DRAFT_PHOTOS,
  writeDraft,
  type DraftContent,
  type DraftStorage,
  type OpenedDraft,
} from "@/lib/shoot-draft";

// Reference photos of the order draft, kept in IndexedDB next to the
// localStorage draft (photos are too big for localStorage). They survive a
// reload, the switch to the mail app and the Google redirect, and go with the
// draft: moved when a visitor's draft is adopted, removed on publish or
// "discard". Without IndexedDB (server render, some private modes) every call
// is a no-op and the draft's photoCount lets the form ask for them again.

/** Where draft photos are kept, per draft key. Fakeable for tests. */
export interface PhotoStore {
  /** Replaces the photos under `key`. False when they could not be stored. */
  save(key: string, files: Blob[]): Promise<boolean>;
  /** The photos under `key`; null when there are none or they can't be read. */
  load(key: string): Promise<File[] | null>;
  /** `to` gets the photos of `from` (or none), `from` is emptied. */
  move(from: string, to: string): Promise<void>;
  clear(key: string): Promise<void>;
}

const NO_PHOTO_STORE: PhotoStore = {
  save: async () => false,
  load: async () => null,
  move: async () => {},
  clear: async () => {},
};

const DB_NAME = "rintakez-shoot-draft";
const DB_VERSION = 1;
const STORE = "photos";

type StoredPhoto = { name: string; type: string; data: ArrayBuffer };

function browserIndexedDb(): IDBFactory | null {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDB;
  } catch {
    // Some sandboxed frames throw on access.
    return null;
  }
}

async function toStored(blob: Blob, index: number): Promise<StoredPhoto> {
  return {
    name: blob instanceof File && blob.name ? blob.name : `reference-${index + 1}.jpg`,
    type: blob.type || "image/jpeg",
    // Bytes rather than a Blob: older Safari versions refuse Blobs in IndexedDB.
    data: await blob.arrayBuffer(),
  };
}

function toFiles(value: unknown): File[] | null {
  if (!Array.isArray(value)) return null;
  const files = value
    .filter(
      (p): p is StoredPhoto =>
        !!p &&
        typeof p === "object" &&
        typeof (p as StoredPhoto).name === "string" &&
        typeof (p as StoredPhoto).type === "string" &&
        (p as StoredPhoto).data instanceof ArrayBuffer
    )
    .map((p) => new File([p.data], p.name, { type: p.type }));
  return files.length > 0 ? files : null;
}

/**
 * The IndexedDB photo store. Calls run one after another in call order, so a
 * move or clear never overtakes a save that was asked for earlier.
 */
export function createIdbPhotoStore(
  factory: IDBFactory | null = browserIndexedDb()
): PhotoStore {
  if (!factory) return NO_PHOTO_STORE;
  const idb = factory;

  // Opened once; a refused database (private mode) stays refused.
  let opening: Promise<IDBDatabase | null> | null = null;
  function open(): Promise<IDBDatabase | null> {
    opening ??= new Promise((resolve) => {
      try {
        const request = idb.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) {
            request.result.createObjectStore(STORE);
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          // Let a newer version in another tab upgrade; reopen on next use.
          db.onversionchange = () => {
            db.close();
            opening = null;
          };
          resolve(db);
        };
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return opening;
  }

  /** One transaction; resolves with what `work` reported once it commits. */
  function transact<T>(
    db: IDBDatabase,
    mode: IDBTransactionMode,
    fallback: T,
    work: (store: IDBObjectStore, report: (value: T) => void) => void
  ): Promise<T> {
    return new Promise((resolve) => {
      let result = fallback;
      try {
        const tx = db.transaction(STORE, mode);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => resolve(fallback);
        tx.onabort = () => resolve(fallback);
        work(tx.objectStore(STORE), (value) => {
          result = value;
        });
      } catch {
        resolve(fallback);
      }
    });
  }

  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(fallback: T, task: (db: IDBDatabase) => Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      try {
        const db = await open();
        return db ? await task(db) : fallback;
      } catch {
        return fallback;
      }
    });
    queue = run;
    return run;
  }

  return {
    save: (key, files) =>
      enqueue(false, async (db) => {
        const photos = await Promise.all(files.map(toStored));
        return transact(db, "readwrite", false, (store, report) => {
          if (photos.length > 0) store.put(photos, key);
          else store.delete(key);
          report(true);
        });
      }),
    load: (key) =>
      enqueue<File[] | null>(null, (db) =>
        transact<File[] | null>(db, "readonly", null, (store, report) => {
          const request = store.get(key);
          request.onsuccess = () => report(toFiles(request.result));
        })
      ),
    move: (from, to) =>
      enqueue(undefined, (db) =>
        transact(db, "readwrite", undefined, (store) => {
          const request = store.get(from);
          request.onsuccess = () => {
            if (request.result === undefined) store.delete(to);
            else store.put(request.result, to);
            store.delete(from);
          };
        })
      ),
    clear: (key) =>
      enqueue(undefined, (db) =>
        transact(db, "readwrite", undefined, (store) => {
          store.delete(key);
        })
      ),
  };
}

/**
 * The photos of the draft the form opened with. Signed in, the visitor's
 * photos follow an adopted draft (move: they replace whatever the older user
 * draft had, none included) and are dropped otherwise; a visitor without a
 * draft has their leftovers dropped. `lost` = the draft had photos but none
 * came back (no IndexedDB, or it was cleared).
 */
export async function openDraftPhotos(
  store: PhotoStore,
  opened: Pick<OpenedDraft, "key" | "draft" | "adopted">
): Promise<{ files: File[]; lost: boolean }> {
  if (opened.key !== ANON_DRAFT_KEY) {
    if (opened.adopted) await store.move(ANON_DRAFT_KEY, opened.key);
    else await store.clear(ANON_DRAFT_KEY);
  } else if (!opened.draft) {
    await store.clear(ANON_DRAFT_KEY);
  }
  if (!opened.draft || opened.draft.photoCount === 0) return { files: [], lost: false };
  const files = ((await store.load(opened.key)) ?? []).slice(0, MAX_DRAFT_PHOTOS);
  return { files, lost: opened.draft.photoCount > 0 && files.length === 0 };
}

export interface DraftPhotoSaver {
  readonly store: PhotoStore;
  /** The photo downscaled for upload and storage, computed once per file. */
  small(file: File): Promise<Blob>;
  /** Restored photos were stored downscaled: use them as they are. */
  keep(files: File[]): void;
  /**
   * Stores the current photo list under the key that is current once the
   * photos are downscaled. A save overtaken by a newer one stores nothing.
   */
  save(key: () => string, files: File[]): Promise<boolean>;
  /** Removes the photos under these keys; a save still downscaling is dropped. */
  clear(keys: string[]): Promise<void>;
}

export function createDraftPhotoSaver(
  store: PhotoStore,
  shrink: (file: File) => Promise<Blob>
): DraftPhotoSaver {
  const shrunk = new WeakMap<File, Promise<Blob>>();
  let latest = 0;
  function small(file: File): Promise<Blob> {
    let blob = shrunk.get(file);
    if (!blob) {
      blob = shrink(file);
      shrunk.set(file, blob);
    }
    return blob;
  }
  return {
    store,
    small,
    keep(files) {
      for (const file of files) shrunk.set(file, Promise.resolve(file));
    },
    async save(key, files) {
      const run = ++latest;
      let blobs: Blob[];
      try {
        blobs = await Promise.all(files.map(small));
      } catch {
        return false;
      }
      if (run !== latest) return false;
      return store.save(key(), blobs);
    },
    async clear(keys) {
      latest++;
      await Promise.all([...new Set(keys)].map((key) => store.clear(key)));
    },
  };
}

/**
 * Removes the draft and its photos once the shoot is published or the draft
 * discarded: under the form's key and the visitor's key.
 */
export async function dropDraft(
  storage: DraftStorage,
  saver: DraftPhotoSaver,
  key: string
): Promise<void> {
  storage.removeItem(key);
  storage.removeItem(ANON_DRAFT_KEY);
  await saver.clear([key, ANON_DRAFT_KEY]);
}

/**
 * Stores the draft and its photos right away, without the autosave delay:
 * the page is about to be left (Google sign-in).
 */
export async function saveDraftNow(
  storage: DraftStorage,
  saver: DraftPhotoSaver,
  key: string,
  draft: DraftContent,
  files: File[]
): Promise<boolean> {
  writeDraft(storage, key, draft);
  return saver.save(() => key, files);
}

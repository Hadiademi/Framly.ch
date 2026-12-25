/**
 * Finds uploaded images that nothing in the database points to any more and,
 * on request, deletes them. Until 20261222120000_storage_select_own_folder.sql
 * an image removed in the app kept its file, so those files are still online.
 *
 * Counting only (default, changes nothing):
 *   node scripts/clean-orphan-images.mjs            add --list for the paths
 * Deleting (cannot be undone), with exactly the number the count printed:
 *   node scripts/clean-orphan-images.mjs --delete=<number>
 *
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY come from the environment, else
 * the local stack from .env.local. Chat photos are not touched.
 */
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const PAGE = 1000;
const DELETE_BATCH = 100;
/** An upload is stored a moment before its database row: leave new files. */
const MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** Every column that points into a bucket, with a key for stable paging. */
export const SOURCES = {
  avatars: [["profiles", "avatar_url", "id"]],
  portfolio: [
    ["portfolio_images", "storage_path", "id"],
    ["photographer_details", "cover_path", "profile_id"],
  ],
  "shoot-refs": [["shoot_images", "storage_path", "id"]],
};

/** The object path of a stored reference: a path, or a full storage URL. */
export function toObjectPath(bucket, value) {
  if (!/^https?:\/\//.test(value)) return value;
  const { pathname } = new URL(value);
  const at = pathname.indexOf(`/${bucket}/`);
  // Another site's picture (e.g. a Google avatar) is no file of ours.
  return at < 0 ? null : decodeURIComponent(pathname.slice(at + bucket.length + 2));
}

/**
 * @param {string} bucket
 * @param {{ path: string, createdAt: string | null }[]} files
 * @param {string[]} references
 * @param {number} now
 */
export function findOrphans(bucket, files, references, now) {
  const used = new Set(references.map((r) => toObjectPath(bucket, r)).filter(Boolean));
  const unused = files.filter((f) => !used.has(f.path));
  const old = (f) => f.createdAt !== null && now - Date.parse(f.createdAt) >= MIN_AGE_MS;
  return {
    orphans: unused.filter(old).map((f) => f.path),
    tooNew: unused.filter((f) => !old(f)).length,
    missing: [...used].filter((path) => !files.some((f) => f.path === path)).length,
  };
}

export async function listFiles(db, bucket, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage
      .from(bucket)
      .list(prefix, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw error;
    for (const entry of data) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) files.push(...(await listFiles(db, bucket, path)));
      else files.push({ path, createdAt: entry.created_at ?? null, metadata: entry.metadata });
    }
    if (data.length < PAGE) return files;
  }
}

/**
 * All values of a column. Pages by key until a page comes back empty: with
 * offsets, a row deleted between two pages would hide another one, and its
 * file would look unused.
 */
export async function readReferences(db, [table, column, key]) {
  const values = [];
  for (let last = null; ; ) {
    let query = db
      .from(table)
      .select(`${key}, ${column}`)
      .not(column, "is", null)
      .order(key)
      .limit(PAGE);
    if (last !== null) query = query.gt(key, last);
    const { data, error } = await query;
    if (error) throw error;
    if (data.length === 0) return values;
    values.push(...data.map((row) => row[column]));
    last = data.at(-1)[key];
  }
}

async function check(db, bucket) {
  // Files first, references second: a file linked in between counts as used.
  const files = await listFiles(db, bucket);
  const references = (await Promise.all(SOURCES[bucket].map((s) => readReferences(db, s)))).flat();
  return { bucket, files: files.length, ...findOrphans(bucket, files, references, Date.now()) };
}

export function credentials() {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (url || key) {
    if (!url || !key) throw new Error("Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    return { url, key };
  }
  const file = new URL("../.env.local", import.meta.url);
  if (!existsSync(file)) throw new Error("No SUPABASE_URL in the environment and no .env.local.");
  const env = Object.fromEntries(
    [...readFileSync(file, "utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)].map(([, name, value]) => [
      name,
      value.trim().replace(/^["']|["']$/g, ""),
    ])
  );
  return { url: env.NEXT_PUBLIC_SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY };
}

async function main(args) {
  const unknown = args.filter((a) => a !== "--list" && !/^--delete=\d+$/.test(a));
  if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(" ")}`);
  const expected = args.find((a) => a.startsWith("--delete="))?.slice("--delete=".length);

  const { url, key } = credentials();
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  console.log(`Project: ${new URL(url).host}`);

  const results = await Promise.all(Object.keys(SOURCES).map((bucket) => check(db, bucket)));
  for (const r of results) {
    console.log(
      `${r.bucket}: ${r.files} files, ${r.orphans.length} unused, ` +
        `${r.tooNew} unused but newer than 24 h (kept), ${r.missing} referenced but missing`
    );
    if (args.includes("--list")) for (const path of r.orphans) console.log(`  ${path}`);
  }
  const total = results.reduce((sum, r) => sum + r.orphans.length, 0);
  if (expected === undefined) return console.log(`Unused in total: ${total}. Nothing was changed.`);
  if (Number(expected) !== total)
    throw new Error(`--delete=${expected} but ${total} unused files were found. Nothing was changed.`);

  let deleted = 0;
  for (const { bucket, orphans } of results) {
    for (let i = 0; i < orphans.length; i += DELETE_BATCH) {
      const { data, error } = await db.storage.from(bucket).remove(orphans.slice(i, i + DELETE_BATCH));
      if (error) throw new Error(`${bucket}: ${error.message} (${deleted} deleted so far)`);
      deleted += data.length;
    }
  }
  console.log(`Deleted ${deleted} of ${total}.`);
  if (deleted !== total) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

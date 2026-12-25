/**
 * Photos uploaded before the speed release say "keep me for an hour". This
 * tells the public ones the same as new uploads: 31 days (PUBLIC_PHOTO_MAX_AGE
 * in src/lib/uploads.ts). Storage only takes that along with the file, so each
 * file is stored again as it is, under the same name, and compared afterwards.
 *
 * Counting only (default, changes nothing):
 *   node scripts/keep-photos-longer.mjs
 * One file to try, then all of them:
 *   node scripts/keep-photos-longer.mjs --write=portfolio/<path>
 *   node scripts/keep-photos-longer.mjs --write
 *
 * Credentials as in clean-orphan-images.mjs. Private photos are not touched.
 */
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { credentials, listFiles } from "./clean-orphan-images.mjs";

const BUCKETS = ["portfolio", "avatars"];
const MAX_AGE = "2678400";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function read(db, bucket, path) {
  // The address is another one each time, so no cache answers for the storage.
  const { data, error } = await db.storage.from(bucket).download(`${path}?t=${Date.now()}`);
  if (error) throw new Error(`${bucket}/${path}: ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}

async function main(args) {
  const write = args.find((a) => a === "--write" || a.startsWith("--write="));
  if (args.length > (write ? 1 : 0)) throw new Error(`Unknown argument: ${args.join(" ")}`);
  const only = write?.split("=")[1];

  const { url, key } = credentials();
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  console.log(`Project: ${new URL(url).host}`);

  const short = [];
  for (const bucket of BUCKETS) {
    const files = await listFiles(db, bucket);
    const own = files.filter((f) => f.metadata?.cacheControl !== `max-age=${MAX_AGE}`);
    console.log(`${bucket}: ${files.length} files, ${own.length} kept for a short time`);
    short.push(...own.map((f) => ({ bucket, ...f })));
  }
  if (!write) return console.log("Nothing was changed.");

  const wanted = only ? short.filter((f) => `${f.bucket}/${f.path}` === only) : short;
  if (wanted.length === 0) throw new Error("No such file. Nothing was changed.");
  for (const [i, { bucket, path, metadata }] of wanted.entries()) {
    const before = await read(db, bucket, path);
    if (before.length !== metadata.size)
      throw new Error(`${bucket}/${path}: read ${before.length} of ${metadata.size} bytes. Stopped.`);
    const { error } = await db.storage
      .from(bucket)
      .update(path, before, { cacheControl: MAX_AGE, contentType: metadata.mimetype });
    if (error) throw new Error(`${bucket}/${path}: ${error.message} (${i} done)`);
    if (hash(await read(db, bucket, path)) !== hash(before))
      throw new Error(`${bucket}/${path}: not the same file any more. Stopped after ${i + 1}.`);
    console.log(`${i + 1} of ${wanted.length}: ${bucket}/${path}`);
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

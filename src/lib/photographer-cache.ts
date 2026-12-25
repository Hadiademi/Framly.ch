import { revalidateTag } from "next/cache";

/**
 * After a photo was added or the order changed: the profile and every list
 * that shows this person's first photos.
 */
export function refreshPhotographerPhotos(userId: string): void {
  revalidateTag(`photographer:${userId}`, "max");
  revalidateTag("photographers-directory", "max");
}

/**
 * Drop every cached page that may link to an image file just deleted: the
 * public profile, and the directory, landing and canton/type lists. `expire: 0`
 * because the usual "max" serves the old page once more, and its picture is
 * gone.
 */
export function expirePhotographerImages(userId: string): void {
  revalidateTag(`photographer:${userId}`, { expire: 0 });
  revalidateTag("photographers-directory", { expire: 0 });
}

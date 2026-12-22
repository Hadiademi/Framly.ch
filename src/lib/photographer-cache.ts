import { revalidateTag } from "next/cache";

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

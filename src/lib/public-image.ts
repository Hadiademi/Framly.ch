const STORAGE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/`;

/**
 * Whether a picture lies in our own public storage. Those may go through the
 * image optimizer and stay in its cache for long. Everything else is shown as
 * it is: a portrait from Google comes small already and from a host the
 * optimizer refuses, and a private photo's address is different every hour,
 * so it would be resized for nothing and stay behind in the cache.
 */
export const isPublicImage = (src: string): boolean => src.startsWith(`${STORAGE}public/`);

/** Whether the image optimizer takes a picture at all: from our own storage only (next.config.ts). */
export const isOwnImage = (src: string): boolean => src.startsWith(STORAGE);

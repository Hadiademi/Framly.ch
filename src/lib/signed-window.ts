/**
 * Addresses of private photos work for an hour. They are signed once per 45
 * minutes, so that caches along the way see the same address for a while, and
 * one is at most that old when a page hands it out.
 */
export const SIGNED_WINDOW_S = 45 * 60;

/** Number of the current window: goes into the cache key next to what is signed. */
export const signedWindow = () => String(Math.floor(Date.now() / 1000 / SIGNED_WINDOW_S));

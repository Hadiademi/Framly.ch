import type { Metadata } from "next";

// Which public pages are worth a search engine's time. The sitemap and the
// pages' own robots meta both read these rules, so a page can never be listed
// in one and refused by the other. Everything is decided from live data: a page
// comes back by itself once it has content.

/** Out of the index, but its links are still followed. */
export const NOINDEX: Metadata["robots"] = { index: false, follow: true };

/**
 * A canton x shoot-type page is a comparison page; with one photographer it
 * only repeats that person's profile card under another heading.
 */
export const MIN_LANDING_PHOTOGRAPHERS = 2;

export function isLandingIndexable(photographerCount: number): boolean {
  return photographerCount >= MIN_LANDING_PHOTOGRAPHERS;
}

/** A profile with neither a bio nor a photo says nothing beyond the template. */
export function isProfileIndexable(profile: {
  bio: string | null;
  portfolioCount: number;
}): boolean {
  return profile.portfolioCount > 0 || Boolean(profile.bio?.trim());
}

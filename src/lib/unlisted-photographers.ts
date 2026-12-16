/**
 * Photographer profiles left out of every public list: the directory, canton
 * pages, recommendations, search suggestions and the sitemap. For internal
 * accounts used to test the live site. The account works normally and its
 * profile still opens by direct link (not indexable); remove the id to list it.
 */
export const UNLISTED_PHOTOGRAPHER_IDS: readonly string[] = [
  "bce8856a-89ec-4c35-8f43-946c005ad3d6",
];

export function isListedPhotographer(id: string): boolean {
  return !UNLISTED_PHOTOGRAPHER_IDS.includes(id);
}

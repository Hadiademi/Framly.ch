import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["de", "fr", "en"],
  defaultLocale: "de",
  // Pages emit their own hreflang block (buildAlternates, x-default = /de).
  // The middleware's HTTP Link header would add a second x-default pointing
  // at "/", so it is switched off. Only that header is affected.
  alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];

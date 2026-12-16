import { describe, expect, it } from "vitest";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { PricingFaq } from "./pricing-faq";
import de from "@/i18n/messages/de.json";
import fr from "@/i18n/messages/fr.json";
import en from "@/i18n/messages/en.json";

const MESSAGES = { de, fr, en } as const;

function render(locale: keyof typeof MESSAGES) {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages: MESSAGES[locale] } as unknown as ComponentProps<typeof NextIntlClientProvider>,
      createElement(PricingFaq)
    )
  );
}

const decode = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("PricingFaq server HTML", () => {
  for (const locale of ["de", "fr", "en"] as const) {
    it(`${locale}: all four answers are in the HTML, only the first is open`, () => {
      const html = render(locale);
      const decoded = decode(html);
      const faq = MESSAGES[locale].billing.pricing as Record<string, string>;
      for (const n of [1, 2, 3, 4]) {
        expect(decoded).toContain(faq[`faqA${n}`]);
      }
      for (const n of [0, 1, 2, 3]) {
        const tag = html.match(new RegExp(`<p[^>]*id="pricing-faq-panel-${n}"[^>]*>`))?.[0];
        expect(tag, `panel ${n}`).toBeTruthy();
        expect(/\shidden(=|\s|>)/.test(tag!), `panel ${n} hidden`).toBe(n !== 0);
        expect(tag).toContain('role="region"');
        // a display utility on the panel would override [hidden]
        expect(tag).not.toMatch(/class="[^"]*\b(block|flex|grid|inline)\b/);
      }
    });
  }
});

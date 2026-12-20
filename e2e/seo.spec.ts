// Precondition: run `npx supabase db reset` for clean seed state.
import { test, expect, type Page } from "@playwright/test";
import { SEED, login } from "./helpers";

async function robotsMeta(page: Page) {
  return (
    await page
      .locator('meta[name="robots"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("content") ?? ""))
  ).join(" | ");
}

// Technical SEO guards (no sign-in needed).
test.describe("seo", () => {
  test.setTimeout(60_000);

  test("an unknown URL shows the branded 404 in the page's language", async ({ page }) => {
    // Was Next's default English 404 with no lang attribute and no way back.
    // It must stay a real 404 for crawlers (no Suspense boundary above the
    // catch-all), not a 200 "soft 404".
    const response = await page.goto("/fr/cette-page-nexiste-pas");
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const robots = await page.locator('meta[name="robots"]').evaluateAll((els) =>
      els.map((e) => e.getAttribute("content"))
    );
    expect(robots.length).toBeGreaterThan(0);
    for (const r of robots) expect(r).toContain("noindex");
    await page.getByRole("link", { name: /accueil/i }).click();
    await expect(page).toHaveURL(/\/fr$/);
  });

  test("the landing page has one H1 and the slogan as a small line", async ({ page }) => {
    const expected = {
      de: ["Fotograf:innen in der Schweiz finden", "Foto & Video. Direkt. Schweizweit."],
      fr: ["Trouver des photographes en Suisse", "Photo & vidéo. En direct. Partout en Suisse."],
      en: ["Find photographers in Switzerland", "Photo & video. Direct. Across Switzerland."],
    };
    for (const [locale, [h1, slogan]] of Object.entries(expected)) {
      await page.goto(`/${locale}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      await expect(page.getByText(slogan, { exact: true })).toBeVisible();
    }
  });

  test("canton pages use the canton's own preposition and a search title", async ({ page }) => {
    await page.goto("/de/photographers/VS/wedding");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hochzeitsfotografen im Wallis");
    await expect(page).toHaveTitle("Hochzeitsfotografen im Wallis – Offerten vergleichen — Framly");

    await page.goto("/fr/photographers/TI/portrait");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Photographes de portrait au Tessin");
  });

  test("the home page has a search title and hreflang incl. x-default", async ({ page }) => {
    await page.goto("/de");
    await expect(page).toHaveTitle("Fotograf in der Schweiz finden – Offerten vergleichen | Framly");
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/de$/);
    await expect(page.locator('link[rel="alternate"][hreflang="fr"]')).toHaveCount(1);
  });

  test("hreflang comes from the HTML only, with one x-default", async ({ page, request }) => {
    const res = await request.get("/de");
    expect(res.headers()["link"] ?? "").not.toContain("hreflang");

    await page.goto("/de");
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/de$/);

    await page.goto("/de/pricing");
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/de\/pricing$/);
  });

  test("the landing page tells clients it is free and offers a contact by email", async ({ page }) => {
    await page.goto("/de");
    await expect(page.getByTestId("landing-free-note")).toBeVisible();
    const contact = page.getByTestId("contact-help");
    await expect(contact).toBeVisible();
    await expect(contact.locator('a[href^="mailto:"]')).toHaveCount(1);
    await expect(contact.locator('a[href^="tel:"]')).toHaveCount(0);
  });

  test("the landing header stays on one line per row on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const locale of ["de", "fr", "en"]) {
      await page.goto(`/${locale}`);
      const pricing = page.locator(`header a[href="/${locale}/pricing"]:visible`);
      await expect(pricing).toHaveCount(1);
      expect((await pricing.boundingBox())!.height, locale).toBeLessThan(30);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow, locale).toBeLessThanOrEqual(0);
    }
  });

  test("the contact page has its own meta description", async ({ page }) => {
    const description = async (path: string) => {
      await page.goto(path);
      return page.locator('meta[name="description"]').getAttribute("content");
    };
    const home = await description("/de");
    const contact = await description("/de/contact");
    expect(contact).toBeTruthy();
    expect(contact).not.toBe(home);
  });

  test("every FAQ answer is in the raw pricing HTML and a closed one opens on click", async ({ page, request }) => {
    const html = await (await request.get("/de/pricing")).text();
    for (const n of [0, 1, 2, 3]) expect(html, `panel ${n}`).toContain(`id="pricing-faq-panel-${n}"`);

    await page.goto("/de/pricing");
    const panel = page.locator("#pricing-faq-panel-1");
    await expect(panel).toBeHidden();
    await page.locator("#pricing-faq-button-1").click();
    await expect(panel).toBeVisible();
  });

  test("visitors see the client note on the pricing page", async ({ page }) => {
    await page.goto("/de/pricing");
    const note = page.getByTestId("pricing-client-note");
    await expect(note).toBeVisible();
    // Visitors go straight to the order form and sign up at its end.
    await expect(note.getByRole("link", { name: "Auftrag erstellen" })).toHaveAttribute("href", /\/shoots\/new$/);
  });

  // Review UI-04: logged-out visitors on the directory, shoot, profile,
  // canton and pricing pages had no footer, so no Impressum / Datenschutz /
  // AGB link on the pages search traffic lands on.
  test("public marketplace pages show the legal footer to visitors", async ({ page }) => {
    for (const path of ["/de/photographers", "/de/shoots", "/de/pricing", "/de/photographers/ZH/event"]) {
      await page.goto(path);
      const footer = page.locator("footer");
      await expect(footer.getByRole("link", { name: "Impressum" }), path).toBeVisible();
      await expect(footer.locator('a[href$="/datenschutz"]'), path).toHaveCount(1);
      await expect(footer.locator('a[href$="/agb"]'), path).toHaveCount(1);
    }
  });

  test("the sitemap lists the contact page", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/de/contact</loc>");
    expect(xml).toContain("/fr/contact</loc>");
  });

  test("sign-in pages are not indexable and not in the sitemap", async ({ page, request }) => {
    for (const path of ["/de/login", "/de/register", "/de/forgot-password", "/de/reset-password"]) {
      await page.goto(path);
      expect(await robotsMeta(page), path).toContain("noindex");
    }
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).not.toMatch(/\/(login|register)<\/loc>/);
  });

  // noindex only works if the crawler may fetch the page: a robots.txt block
  // would hide the tag and the bare URL could still be listed.
  test("account pages are not indexable and not blocked in robots.txt", async ({ page, request }) => {
    const robotsTxt = await (await request.get("/robots.txt")).text();
    expect(robotsTxt).not.toMatch(/Disallow: \/\*\//);
    expect(robotsTxt).toContain("Disallow: /auth/");

    // A visitor (and Googlebot) never gets past the sign-in page; the order
    // form is open to visitors but stays noindex.
    for (const path of ["/de/home", "/de/shoots/new", "/de/notifications"]) {
      await page.goto(path);
      expect(await robotsMeta(page), path).toContain("noindex");
    }
    await login(page, SEED.admin.email, SEED.admin.password);
    for (const path of ["/de/profile", "/de/messages", "/de/notifications", "/de/admin", "/de/admin/users"]) {
      await page.goto(path);
      expect(await robotsMeta(page), path).toContain("noindex");
    }
  });

  test("a client's shoot is open to visitors but never indexable or in the sitemap", async ({ page, request }) => {
    await page.goto("/de/shoots");
    const href = await page
      .getByTestId("browse-list")
      .locator('a[href*="/shoots/"]')
      .first()
      .getAttribute("href");
    const response = await page.goto(href!);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await robotsMeta(page)).toContain("noindex");

    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).not.toMatch(/\/shoots\/[^<]+<\/loc>/);
  });

  test("canton pages without enough photographers are not indexable", async ({ page, request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const listed = [...xml.matchAll(/\/de\/photographers\/([A-Z]{2}\/[a-z]+)<\/loc>/g)].map((m) => m[1]);
    const all = ["ZH", "BE", "BS", "UR", "JU", "AI"].flatMap((c) =>
      ["wedding", "portrait", "commercial", "sport"].map((t) => `${c}/${t}`)
    );
    // The sitemap and the page's own meta must always agree.
    for (const combo of all) {
      await page.goto(`/de/photographers/${combo}`);
      const noindex = (await robotsMeta(page)).includes("noindex");
      expect(noindex, combo).toBe(!listed.includes(combo));
    }
  });

  test("the pages meant for search stay indexable", async ({ page, request }) => {
    for (const path of ["/de", "/de/pricing", "/de/contact", "/de/photographers", "/de/shoots"]) {
      await page.goto(path);
      expect(await robotsMeta(page), path).not.toContain("noindex");
    }
    const xml = await (await request.get("/sitemap.xml")).text();
    const profile = xml.match(/\/de\/photographers\/[0-9a-f-]{36}(?=<\/loc>)/)?.[0];
    expect(profile).toBeTruthy();
    await page.goto(profile!);
    expect(await robotsMeta(page), profile).not.toContain("noindex");
  });
});

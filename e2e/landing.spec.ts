// Precondition: run `npx supabase db reset` for clean seed state.
import { test, expect, type Page } from "@playwright/test";
import { SEED, login } from "./helpers";

const place = (page: Page) => page.getByTestId("landing-place");
const post = (page: Page) => page.getByTestId("landing-post");
// Not page-wide: the language select in the header has options of its own.
const matches = (page: Page) => page.getByRole("listbox").getByRole("option");
/** By keyboard: the dev server's own badge covers this button on a phone. */
const openMenu = (page: Page) => page.getByTestId("landing-menu-open").press("Enter");
const question = (page: Page) => page.getByRole("heading", { level: 1 });

test.describe("landing page", () => {
  test.setTimeout(60_000);

  test("a chosen place goes from the map into the order form", async ({ page }) => {
    await page.goto("/de");
    await expect(post(page)).toHaveText("Auftrag in Chur erstellen");

    await place(page).fill("zermat");
    await matches(page).filter({ hasText: "Zermatt" }).click();
    await expect(place(page)).toHaveValue("Zermatt");
    await expect(post(page)).toHaveText("Auftrag in Zermatt erstellen");

    await post(page).click();
    await expect(page).toHaveURL(/\/de\/shoots\/new\?/);
    await page.getByTestId("shoot-type-portrait").click();
    await page.getByTestId("shoot-next").click();
    await expect(page.getByTestId("shoot-city")).toHaveValue("Zermatt");
    await expect(page.getByTestId("shoot-canton")).toHaveValue("VS");
  });

  test("the place field works by keyboard, by postcode and with other names", async ({ page }) => {
    await page.goto("/de");
    await place(page).fill("8005");
    await expect(matches(page)).toHaveCount(1);
    await place(page).press("Enter");
    await expect(place(page)).toHaveValue("Zürich");

    await place(page).fill("Basel");
    await expect(matches(page).first()).toHaveAttribute("aria-selected", "true");
    await place(page).press("ArrowDown");
    await expect(matches(page).nth(1)).toHaveAttribute("aria-selected", "true");
    await place(page).press("ArrowUp");
    await place(page).press("Enter");
    await expect(place(page)).toHaveValue("Basel");

    await place(page).fill("Genf");
    await expect(matches(page).first()).toHaveText(/Genève/);
    await place(page).press("Enter");
    await expect(place(page)).toHaveValue("Genève");

    // Nothing chosen: the field shows the place again that still counts.
    await place(page).fill("xyz");
    await expect(matches(page)).toHaveCount(0);
    await place(page).press("Escape");
    await expect(place(page)).toHaveValue("Genève");
    await place(page).fill("Chu");
    await place(page).blur();
    await expect(place(page)).toHaveValue("Genève");
  });

  test("the switch turns the page to open shoots and keeps the place", async ({ page }) => {
    await page.goto("/de");
    await place(page).fill("Basel");
    await matches(page).first().click();
    await page.getByTestId("landing-side-photographer").click();
    await expect(question(page)).toHaveText("Wo suchst du Aufträge?");
    await expect(place(page)).toHaveValue("Basel");

    // The seed has an open shoot in Basel; it is the nearest, so it is chosen.
    const offer = page.locator("#main").getByRole("link", { name: "Angebot abgeben" });
    await expect(offer.first()).toHaveAttribute("href", /\/de\/shoots\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("link", { name: "Aufträge in Basel-Stadt ansehen" })).toHaveAttribute(
      "href",
      "/de/shoots?canton=BS"
    );

    await page.getByRole("link", { name: "Als Fotograf:in starten" }).click();
    await expect(page).toHaveURL(/\/de\/register\?role=photographer$/);
    await expect(page.getByTestId("register-role-photographer")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  test("the slider moves the sun", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/de");
    const hour = page.getByTestId("landing-hour");
    await expect(hour).toHaveAttribute("aria-valuetext", "19:30 Uhr, Abendlicht");
    await hour.fill("6");
    await expect(hour).toHaveAttribute("aria-valuetext", "06:00 Uhr, Goldene Stunde");
    // The canvas takes over from the still picture once the hours are loaded.
    await expect(page.locator("#main canvas")).toHaveAttribute("data-live", "true");
    await hour.press("ArrowRight");
    await expect(hour).toHaveAttribute("aria-valuetext", "06:15 Uhr, Goldene Stunde");
  });

  test("a signed-in photographer starts with the shoots", async ({ page }) => {
    await login(page, SEED.photographer.email, SEED.photographer.password);
    await page.goto("/de");
    await expect(question(page)).toHaveText("Wo suchst du Aufträge?");
    // Their own town, and nothing that only clients can do.
    await expect(place(page)).toHaveValue("Zürich");
    await expect(page.locator('a[href^="/de/shoots/new"]')).toHaveCount(0);
    await expect(page.locator('a[href^="/de/register"]')).toHaveCount(0);
    await page.getByTestId("landing-side-client").click();
    await expect(post(page)).toHaveCount(0);
  });

  test("the dark view is remembered", async ({ page }) => {
    await page.goto("/de");
    await page.getByTestId("landing-theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByTestId("landing-theme")).toHaveText("Helle Ansicht");
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test("nothing is cut off in any language, on either side", async ({ page }) => {
      for (const locale of ["de", "fr", "en"]) {
        await page.goto(`/${locale}`);
        for (const side of ["client", "photographer"]) {
          await page.getByTestId(`landing-side-${side}`).click();
          const cut = await page.evaluate(() => {
            const wide = document.documentElement.clientWidth;
            const out = [...document.querySelectorAll("#main :is(a, button, h1, h2, p, input), header :is(a, button)")]
              .filter((el) => el.checkVisibility() && !el.closest("dialog"))
              // The photo rows are made to be swiped.
              .filter((el) => !el.matches('[data-testid="landing-photographer"]'))
              .filter((el) => {
                const box = el.getBoundingClientRect();
                return box.right > wide + 1 || box.left < -1 || el.scrollWidth > el.clientWidth + 1;
              })
              .map((el) => el.textContent);
            return { out, overflow: document.documentElement.scrollWidth - wide };
          });
          expect(cut, `${locale} ${side}`).toEqual({ out: [], overflow: 0 });
        }
      }
    });

    test("the menu holds the links, the languages and the order button", async ({ page }) => {
      await page.goto("/de");
      const menu = page.getByTestId("landing-menu");
      await expect(menu).toBeHidden();
      await openMenu(page);
      await expect(menu.getByRole("link", { name: "Auftrag erstellen" })).toBeVisible();
      await expect(menu.locator('a[href="/fr"]')).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(page.getByTestId("landing-menu-open")).toBeFocused();

      await openMenu(page);
      await menu.getByRole("link", { name: "Für Profis" }).click();
      await expect(page).toHaveURL(/\/de\/pricing$/);
    });
  });
});

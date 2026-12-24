// Precondition: run `npx supabase db reset` for clean seed state (CI e2e job does this).
import { test, expect } from "@playwright/test";
import { SEED, fillWhereAndWhen, login } from "./helpers";

// A client finds somebody in the directory first and has no shoot for them yet:
// the order form remembers who was meant, and asks them once it is online.
test("an order that began on a photographer's profile asks that photographer", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, SEED.client2.email, SEED.client2.password);
  await page.goto("/de/photographers");
  await page.getByTestId("photographer-card").first().click();
  await expect(page).toHaveURL(/\/photographers\/[0-9a-f-]{36}$/);
  const id = page.url().match(/photographers\/([0-9a-f-]{36})/)![1];
  const name = (await page.locator("h1").innerText()).split("\n")[0].trim();

  // With or without an open shoot of theirs, the way to a new one is there.
  const other = page.getByTestId("invite-other");
  if (await other.isVisible()) await other.click();
  await page.locator(`a[href$="/shoots/new?fuer=${id}"]`).last().click();
  await expect(page.getByTestId("shoot-asked")).toContainText(name);

  await page.getByTestId("shoot-type-portrait").click();
  await page.getByTestId("shoot-next").click();
  await fillWhereAndWhen(page, "Bern");
  await page.getByTestId("shoot-next").click();
  await page.getByTestId("shoot-title").fill(`E2E Anfrage ${Date.now()}`);
  await page.getByTestId("shoot-brief").fill("Automatisierter Test für eine direkte Anfrage.");
  await page.getByTestId("shoot-budget-min").fill("400");
  await page.getByTestId("shoot-budget-max").fill("800");

  // A reload without the address loses nothing: the draft knows it, too.
  await page.waitForTimeout(800);
  await page.goto("/de/shoots/new");
  await expect(page.getByTestId("shoot-asked")).toContainText(name);
  for (let step = 0; step < 2 && !(await page.getByTestId("shoot-submit").isVisible()); step++) {
    await page.getByTestId("shoot-next").click();
  }
  await page.getByTestId("shoot-submit").click();

  await expect(page.getByTestId("published-asked")).toContainText(name, { timeout: 30_000 });
  await expect(page.getByTestId("published-asked")).toContainText("hat deine Anfrage bekommen");
});

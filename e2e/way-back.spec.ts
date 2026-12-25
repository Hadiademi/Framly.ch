// Precondition: run `npx supabase db reset` for clean seed state (CI e2e job does this).
import { expect, test } from "@playwright/test";
import { SEED, fillWhereAndWhen } from "./helpers";

// Booked and done in the seed, so only the two people in it may see it.
const BOOKED = "a0000000-0000-0000-0001-000000000006";

test.describe("finding the way back", () => {
  test("a link from an e-mail leads through signing in to the shoot", async ({ page }) => {
    // Without an account the page says what to do instead of "not found".
    await page.goto(`/de/shoots/${BOOKED}`);
    await expect(
      page.getByRole("heading", { level: 1, name: /Dieser Auftrag ist nicht öffentlich/ })
    ).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "Anmelden" }).click();
    await expect(page).toHaveURL(/\/de\/login\?next=/);

    await page.getByTestId("login-email").fill(SEED.client.email);
    await page.getByTestId("login-password").fill(SEED.client.password);
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(new RegExp(`/de/shoots/${BOOKED}$`), { timeout: 20_000 });

    // Signed in already: straight on, and never to somebody else's site.
    await page.goto("/de/login?next=%2Fmy-shoots");
    await expect(page).toHaveURL(/\/de\/my-shoots$/, { timeout: 20_000 });
    await page.goto("/de/login?next=%2Fde%2F%2Fexample.com");
    await expect(page).toHaveURL(/\/de\/home$/, { timeout: 20_000 });
  });

  test("the browser's Back goes one step back in the order form", async ({ page }) => {
    await page.goto("/de/photographers");
    await page.goto("/de/shoots/new");
    await page.getByTestId("shoot-type-wedding").click();
    await page.getByTestId("shoot-next").click();
    await fillWhereAndWhen(page, "Zug");
    await page.getByTestId("shoot-time-typed").fill("930");
    await page.getByTestId("shoot-next").click();
    // A wedding takes longer than a portrait.
    await expect(page.getByTestId("shoot-duration")).toHaveValue("8");

    await page.goBack();
    await expect(page.getByTestId("shoot-place")).toHaveValue("Zug");
    await expect(page.getByTestId("shoot-time-typed")).toHaveValue("09:30");
    await page.goForward();
    await expect(page.getByTestId("shoot-duration")).toBeVisible();

    // The form's own button goes the same way, so nothing piles up.
    await page.getByTestId("shoot-back").click();
    await expect(page.getByTestId("shoot-place")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("shoot-type-wedding")).toHaveAttribute("aria-pressed", "true");
    await page.goBack();
    await expect(page).toHaveURL(/\/de\/photographers$/);
  });
});

// Precondition: run `npx supabase db reset` for clean seed state (CI e2e job does this).
import { test, expect } from "@playwright/test";
import { SEED, closeMoment, confirmDialog, fillWhereAndWhen, login, openPublishedShoot } from "./helpers";

// Seeded open shoot owned by lena that has a pending bid from Marko Brunner.
const SEEDED_OPEN_SHOOT_WITH_BID = "Hochzeit in Zermatt";

test.describe("client flow", () => {
  // Dev server cold-compiles routes on first hit; give each test room.
  test.setTimeout(90_000);

  test("post a shoot, detail page, then it appears in my-shoots", async ({
    page,
  }) => {
    await login(page, SEED.client.email, SEED.client.password);

    const uniqueTitle = `E2E Shoot ${Date.now()}`;

    await page.goto("/de/shoots/new");

    // Step 0 — type
    await page.getByTestId("shoot-type-wedding").click();
    await page.getByTestId("shoot-next").click();

    // Step 1 — where & when
    await fillWhereAndWhen(page, "Genf");
    await page.getByTestId("shoot-next").click();

    // Step 2 — details & budget
    await page.getByTestId("shoot-duration").fill("6");
    await page.getByTestId("shoot-title").fill(uniqueTitle);
    await page
      .getByTestId("shoot-brief")
      .fill("Automatisierter Test-Brief mit genug Zeichen.");
    await page.getByTestId("shoot-budget-min").fill("2000");
    await page.getByTestId("shoot-budget-max").fill("3000");
    await page.getByTestId("shoot-submit").click();

    // "Online." first, then the shoot itself.
    await openPublishedShoot(page);
    await expect(
      page.getByRole("heading", { name: uniqueTitle })
    ).toBeVisible();
    await expect(page.getByTestId("shoot-stepper")).toContainText("Auf Angebote warten");

    // Verify it now appears in my-shoots.
    await page.goto("/de/my-shoots");
    await expect(page.getByTestId("my-shoots-list")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(uniqueTitle, { exact: true })).toBeVisible();
  });

  test("accept a bid on the seeded open shoot reveals contact", async ({
    page,
  }) => {
    await login(page, SEED.client.email, SEED.client.password);

    await page.goto("/de/my-shoots");
    await expect(page.getByTestId("my-shoots-list")).toBeVisible({
      timeout: 20_000,
    });

    // Open the seeded open-shoot-with-bid by its title.
    await page
      .getByText(SEEDED_OPEN_SHOOT_WITH_BID, { exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/de\/shoots\/[0-9a-f-]{36}/, {
      timeout: 20_000,
    });

    const shootUrl = page.url();
    // Marko's offer: he opens the page as the winner below.
    const acceptButton = page
      .locator("article", { hasText: "Marko Brunner" })
      .locator('[data-testid^="bid-accept-"]');
    await expect(acceptButton).toBeVisible({ timeout: 20_000 });
    await acceptButton.click();
    await confirmDialog(page);

    // The booking moment names the photographer and offers to message them
    // in the conversation the booking just opened.
    const moment = page.getByTestId("moment");
    await expect(moment).toContainText("übernimmt deinen Auftrag", { timeout: 20_000 });
    await expect(moment.getByRole("link", { name: /Nachricht an/ })).toHaveAttribute(
      "href",
      /\/de\/messages\/[0-9a-f-]{36}$/
    );
    await closeMoment(page);

    // The page says it is booked and how to reach the photographer.
    await expect(page.getByRole("heading", { level: 1, name: /^Gebucht\./ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("contact-reveal")).toBeVisible();
    await expect(page.getByTestId("contact-email")).toHaveAttribute(
      "href",
      /^mailto:.+@.+/
    );

    // The winning photographer learns of it by opening the shoot: the won
    // moment shows once, and not again on the next visit.
    await page.context().clearCookies();
    await login(page, SEED.photographer.email, SEED.photographer.password);
    await page.goto(shootUrl);
    await closeMoment(page, "der Auftrag gehört dir");
    await page.reload();
    await expect(page.getByTestId("contact-reveal")).toBeVisible({ timeout: 20_000 });
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("moment")).toHaveCount(0);
  });
});
